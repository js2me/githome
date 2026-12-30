import { afterEach, describe, expect, it, vi } from 'vitest';
import { canRemoveTag, matchesTag } from './access';
import { validTagName } from './contracts';
import {
  asset,
  name,
  releasePath,
  root,
  rulesPath,
  setup,
  tagPath,
} from './fixture';
import { directDownload, safeLink } from './links';

afterEach(() => vi.unstubAllGlobals());

describe('tag access and release snapshots', () => {
  it('uses fresh project, actor, tag and release details on encoded paths', async () => {
    const { inspect, fetch } = setup();
    expect(await inspect()).toMatchObject({
      actor: 80,
      level: 40,
      allowed: true,
      tag: { name },
      release: { tag_name: name },
    });
    expect(
      fetch.mock.calls.map(([url]) => url.split('/api/v4')[1]).sort(),
    ).toEqual([root, '/user', tagPath, releasePath].sort());
    for (const [, options] of fetch.mock.calls)
      expect(options.cache).toBe('no-store');
  });
  it.each([
    '',
    '.',
    '..',
    'v1//test',
    '/root',
    'x/..',
    'v1.lock',
    'v2..3',
    'a/ b',
    'v2?',
    'v2#\n',
    'a\\b',
  ])('rejects malformed tag %j', (name) => {
    expect(validTagName(name)).toBe(false);
  });
  it('does not treat an invisible release as absent', async () => {
    const { inspect, tag } = setup(false);
    delete tag.release;
    await expect(inspect()).rejects.toMatchObject({
      key: 'versionActions.changed',
    });
  });
  it('rejects a 404 if the tag reports a release', async () => {
    const { inspect, reads } = setup();
    reads[releasePath] = new Response(null, { status: 404 });
    await expect(inspect()).rejects.toMatchObject({
      key: 'versionActions.changed',
    });
  });
  it.each([
    'wrong tag',
    'wrong annotation',
    'different commit',
    'duplicate asset IDs',
    'inconsistent notes',
    'renamed project',
  ])('refuses inconsistent data: %s', async (issue) => {
    const { inspect, project, current, tag } = setup();
    if (issue === 'wrong tag') tag.name = 'v1';
    if (issue === 'wrong annotation') tag.target = 'a'.repeat(39);
    if (issue === 'different commit') current.commit.id = 'f'.repeat(40);
    if (issue === 'duplicate asset IDs')
      current.assets.links.push({ ...current.assets.links[0] });
    if (issue === 'inconsistent notes') current.description = 'Outdated';
    if (issue === 'renamed project') project.path_with_namespace = 'group/demo';
    await expect(inspect()).rejects.toMatchObject({
      key: 'versionActions.changed',
    });
  });
  it.each([
    { archived: true },
    { marked_for_deletion_at: '2026-11-04' },
    { marked_for_deletion_on: '2026-11-04' },
    { permissions: null },
    { repository_access_level: 'disabled' },
    { releases_access_level: 'disabled' },
    { permissions: { group_access: { access_level: 20 } } },
  ])(
    'offers read-only inspection for a non-writable project %o',
    async (change) => {
      const { inspect, project } = setup();
      Object.assign(project, change);
      expect(await inspect()).toMatchObject({ allowed: false });
    },
  );
  it('lets a developer publish a protected release but not delete its protected tag', async () => {
    const { inspect, tag, reads, project } = setup(false);
    tag.protected = true;
    project.permissions.group_access.access_level = 30;
    reads[rulesPath] = [
      {
        name: '*',
        create_access_levels: [
          {
            access_level: 30,
            access_level_description: 'Developers + Maintainers',
          },
        ],
      },
    ];
    const result = await inspect();
    expect(result.allowed).toBe(true);
    expect(canRemoveTag(result)).toBe(false);
    tag.protected = false;
    expect(canRemoveTag(await inspect())).toBe(true);
  });
  it('uses the complete protected tag list and checks direct group membership', async () => {
    const { inspect, tag, reads, fetch } = setup(false);
    tag.protected = true;
    reads[rulesPath] = Response.json(
      [{ name: 'v1', create_access_levels: [{ user_id: 80 }] }],
      { headers: { 'X-Page': '1', 'X-Next-Page': '2' } },
    );
    reads[`${rulesPath}?page=2`] = [
      { name: 'release/*+signed', create_access_levels: [{ group_id: 7 }] },
    ];
    reads['/groups/7/members/80'] = { id: 80, access_level: 30 };
    expect(canRemoveTag(await inspect())).toBe(true);
    expect(fetch.mock.calls.at(-1)?.[0]).toContain('/groups/7/members/80');
    reads['/groups/7/members/80'] = new Response(null, { status: 404 });
    expect(canRemoveTag(await inspect())).toBe(false);
  });
  it.each([
    [{ access_level: 40, access_level_description: 'Maintainers' }, true],
    [
      { access_level: 40, access_level_description: 'Group', group_id: null },
      false,
    ],
    [
      {
        access_level: 40,
        access_level_description: 'Deploy key',
        deploy_key_id: null,
      },
      false,
    ],
    [{ access_level: 40, deploy_key_id: 80 }, false],
    [{ access_level: 40, user_id: 81 }, false],
    [{ access_level: 0 }, false],
    [{ user_id: 80 }, true],
  ] as const)('checks protected access entry %o', async (entry, allowed) => {
    const { inspect, tag, reads } = setup(false);
    tag.protected = true;
    reads[rulesPath] = [{ name: '*', create_access_levels: [entry] }];
    expect(canRemoveTag(await inspect())).toBe(allowed);
  });
  it('keeps protected versions read-only when rules are hidden', async () => {
    const { inspect, tag, reads } = setup();
    tag.protected = true;
    reads[rulesPath] = new Response(null, { status: 403 });
    expect(await inspect()).toMatchObject({
      allowed: false,
      release: { tag_name: name },
    });
  });
  it.each([
    ['release/*', true],
    ['release*v2*+signed', true],
    ['*signed', true],
    ['release/**.4*', true],
    ['*SIGNed', false],
    ['release/v2.4*4+signed', false],
  ] as const)('matches GitLab wildcard %s', (rule, allowed) => {
    expect(matchesTag(rule, name)).toBe(allowed);
  });
});

describe('untrusted asset URLs', () => {
  it('uses only canonical direct-download paths for the current GitLab project and tag', () => {
    const { scope } = setup();
    const url = asset.direct_asset_url!;
    expect(directDownload(scope, asset)).toEqual({
      href: url,
      path: '/linux.zip',
    });
    for (const direct_asset_url of [
      url.replace('git.example', 'cdn.example'),
      url.replace('/team/demo/', '/team/app/'),
      url.replace('v2.4', 'v2.5'),
      url.replace('/linux.zip', '/bad%2F..%2Ffile'),
      `${url}?key=secret`,
      asset.url,
    ])
      expect(
        directDownload(scope, { ...asset, direct_asset_url }),
      ).toBeUndefined();
  });
  it.each([
    'javascript:alert(1)',
    'data:text/html,abc',
    'file:///home/a',
    '/relative',
    'https://user:pass@cdn.example/file',
    'https://cdn.example/path?private_token=abc',
    'https://cdn.example/path?ACCESS-TOKEN=abc',
    'https://cdn.example/path?jobToken=abc',
    'https://cdn.example/path?authorization=abc',
    'https://cdn.example/private-fixture/file',
    'https://cdn.example/pri%76ate-fixture/file',
  ])('blocks unsafe address %s', (value) => {
    expect(safeLink(value, 'private-fixture')).toBeUndefined();
  });
  it.each(['http', 'https', 'ftp'])('accepts %s addresses', (scheme) => {
    const value = `${scheme}://cdn.example/app.zip`;
    expect(safeLink(value, 'private-fixture')).toBe(value);
  });
});
