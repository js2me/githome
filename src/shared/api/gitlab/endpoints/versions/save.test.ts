import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Operation } from './contracts';
import {
  asset,
  linksPath,
  name,
  release,
  releasePath,
  root,
  rulesPath,
  setup,
  tagPath,
} from './fixture';
import { saveVersion } from './save';

afterEach(() => vi.unstubAllGlobals());

const edit = () => ({
  kind: 'edit' as const,
  fields: { name: 'Updated', description: release.description },
});
const removeRelease = { kind: 'removeRelease', confirmation: name } as const;
const removeTag = { kind: 'removeTag', confirmation: name } as const;
const fields = {
  name: 'Windows',
  url: 'https://cdn.example/windows.zip',
  link_type: 'package',
} as const;
const addAsset = { kind: 'addAsset', fields } as const;
const removeAsset = {
  kind: 'removeAsset',
  id: asset.id,
  confirmation: asset.name,
} as const;

async function ready(withRelease = true, protectedTag = false) {
  const api = setup(withRelease);
  api.tag.protected = protectedTag;
  const state = await api.inspect();
  api.fetch.mockClear();
  return {
    ...api,
    state,
    save: (operation: Operation) =>
      saveVersion(api.scope, state, operation, api.signal),
    lastWrite: () => {
      expect(api.write).toHaveBeenCalledOnce();
      const [url, options] = api.fetch.mock.calls.at(-1)!;
      expect(options.redirect).toBe('error');
      expect(options.cache).toBe('no-store');
      expect(new Headers(options.headers).get('PRIVATE-TOKEN')).toBe(
        'private-fixture',
      );
      return {
        method: options.method,
        path: url.split('/api/v4')[1],
        body: options.body ? JSON.parse(String(options.body)) : undefined,
      };
    },
  };
}

describe('version writes', () => {
  it('deletes a release without deleting its tag', async () => {
    const { write, save, lastWrite } = await ready();
    write.mockReturnValueOnce(Response.json(release));
    await save(removeRelease);
    expect(lastWrite()).toEqual({
      method: 'DELETE',
      path: releasePath,
      body: undefined,
    });
  });
  it('validates protected tag rules before the final tag and release reads and conditions deletion on commit authored date', async () => {
    const { save, lastWrite, fetch } = await ready(false, true);
    await save(removeTag);
    expect(lastWrite()).toEqual({
      method: 'DELETE',
      path: tagPath,
      body: undefined,
    });
    const calls = fetch.mock.calls.map(
      ([url]) => url.split('/api/v4')[1].split('?')[0],
    );
    expect(calls.slice(-4)).toEqual([rulesPath, tagPath, releasePath, tagPath]);
    expect(
      new Headers(fetch.mock.calls.at(-1)?.[1].headers).get(
        'If-Unmodified-Since',
      ),
    ).toBe('Wed, 04 Nov 2026 13:00:00 GMT');
  });
  it('creates a release for the exact tag without defaulting to another ref', async () => {
    const { write, save, lastWrite } = await ready(false);
    write.mockReturnValueOnce(Response.json(release, { status: 201 }));
    const fields = {
      name: release.name,
      description: release.description,
      released_at: release.released_at,
    };
    await save({ kind: 'create', fields });
    expect(lastWrite()).toEqual({
      method: 'POST',
      path: `${root}/releases`,
      body: { ...fields, tag_name: name },
    });
  });
  it('writes only the changed fields of an existing release', async () => {
    const { write, save, lastWrite } = await ready();
    write.mockReturnValueOnce(Response.json({ ...release, name: 'Updated' }));
    await save(edit());
    expect(lastWrite()).toEqual({
      method: 'PUT',
      path: releasePath,
      body: { name: 'Updated' },
    });
  });
  it('supports scheduling a release and clearing notes', async () => {
    const { write, save, lastWrite } = await ready();
    const fields = {
      name: release.name,
      description: '',
      released_at: '2032-11-01T12:30:00Z',
    };
    write.mockReturnValueOnce(
      Response.json({
        ...release,
        ...fields,
        released_at: '2032-11-01T12:30:00.000Z',
      }),
    );
    await save({ kind: 'edit', fields });
    expect(lastWrite()).toEqual({
      method: 'PUT',
      path: releasePath,
      body: { description: '', released_at: fields.released_at },
    });
  });
  it('adds assets only through the GitLab server, never through the file origin', async () => {
    const { write, save, lastWrite, fetch } = await ready();
    const direct_asset_path = '/bin/win.zip';
    const direct_asset_url =
      'https://git.example/team/demo/-/releases/release%2Fv2.4%2Bsigned/downloads/bin/win.zip';
    write.mockReturnValueOnce(
      Response.json({ ...fields, id: 12, direct_asset_url }, { status: 201 }),
    );
    await save({ kind: 'addAsset', fields: { ...fields, direct_asset_path } });
    expect(lastWrite()).toEqual({
      method: 'POST',
      path: linksPath,
      body: { ...fields, direct_asset_path },
    });
    expect(fetch.mock.calls.some(([url]) => url.includes('cdn.example'))).toBe(
      false,
    );
  });
  it('edits the link by ID and retains the existing direct download path', async () => {
    const { write, save, lastWrite } = await ready();
    write.mockReturnValueOnce(Response.json({ ...asset, ...fields }));
    await save({ kind: 'editAsset', id: asset.id, fields });
    expect(lastWrite()).toEqual({
      method: 'PUT',
      path: `${linksPath}/11`,
      body: fields,
    });
  });
  it('unlinks the exact asset', async () => {
    const { write, save, lastWrite } = await ready();
    write.mockReturnValueOnce(Response.json(asset));
    await save(removeAsset);
    expect(lastWrite()).toEqual({
      method: 'DELETE',
      path: `${linksPath}/11`,
      body: undefined,
    });
  });
});

describe('confirmation, freshness and write verification', () => {
  const refused: Operation[] = [
    removeTag,
    { ...removeRelease, confirmation: `${name} ` },
    { kind: 'create', fields: edit().fields },
    {
      kind: 'edit',
      fields: { name: release.name, description: release.description },
    },
    { ...removeAsset, id: 999 },
    { ...removeAsset, confirmation: name },
    { kind: 'editAsset', id: asset.id, fields: asset },
    { kind: 'addAsset', fields: { ...fields, name: asset.name } },
    { kind: 'addAsset', fields: { ...fields, url: asset.url } },
    {
      kind: 'addAsset',
      fields: { ...fields, url: 'https://cdn.example/private-fixture' },
    },
    {
      kind: 'addAsset',
      fields: { ...fields, direct_asset_path: '/bin/../file' },
    },
    {
      kind: 'addAsset',
      fields: { ...fields, direct_asset_path: '/bin//file' },
    },
    {
      kind: 'addAsset',
      fields: { ...fields, direct_asset_path: '/bin/fi le' },
    },
  ];
  it.each(refused)(
    'rejects invalid $kind before contacting GitLab',
    async (operation) => {
      const { save, fetch } = await ready();
      await expect(save(operation)).rejects.toThrow();
      expect(fetch).not.toHaveBeenCalled();
    },
  );
  it('requires the precise tag name', async () => {
    const { save, fetch } = await ready(false);
    await expect(
      save({ ...removeTag, confirmation: 'release' }),
    ).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([
    'project access',
    'project path',
    'actor',
    'archived',
    'tag target',
    'commit',
    'protection',
    'tag note',
    'release timestamp',
    'release milestone',
    'release name',
    'link URL',
    'link ID',
    'link direct URL',
    'protected rules',
  ])('cancels writes after changed %s', async (change) => {
    const { save, project, reads, tag, current, write } = await ready(
      true,
      true,
    );
    if (change === 'project access')
      project.permissions.group_access.access_level = 30;
    if (change === 'project path') project.path_with_namespace = 'other/demo';
    if (change === 'actor') reads['/user'] = { id: 81 };
    if (change === 'archived') Object.assign(project, { archived: true });
    if (change === 'tag target') tag.target = 'd'.repeat(40);
    if (change === 'commit') tag.commit.id = current.commit.id = 'f'.repeat(40);
    if (change === 'protection') tag.protected = false;
    if (change === 'tag note') tag.message = 'New note';
    if (change === 'release timestamp')
      current.released_at = '2029-11-06T12:00:00Z';
    if (change === 'release milestone') current.milestones[0].title = 'January';
    if (change === 'release name') current.name = 'Renamed';
    if (change === 'link URL')
      current.assets.links[0].url = 'https://cdn.example/new';
    if (change === 'link ID') current.assets.links[0].id = 41;
    if (change === 'link direct URL')
      current.assets.links[0].direct_asset_url = 'https://git.example/new';
    if (change === 'protected rules') reads[rulesPath] = [];
    await expect(save(removeRelease)).rejects.toThrow();
    expect(write).not.toHaveBeenCalled();
  });
  it('preserves a release that appeared while the user was confirming tag deletion', async () => {
    const { save, tag, reads, write } = await ready(false);
    tag.release = { tag_name: name, description: release.description };
    reads[releasePath] = release;
    await expect(save(removeTag)).rejects.toMatchObject({
      key: 'versionActions.changed',
    });
    expect(write).not.toHaveBeenCalled();
  });
  it.each([
    'cancelled',
    'different credentials',
    'different confirmation',
    'different draft',
    'different snapshot',
  ])('stops before sending if %s during final read', async (change) => {
    const { save, scope, state, write, controller } = await ready();
    const operation: Operation =
      change === 'different confirmation' ? { ...removeRelease } : edit();
    const pending = save(operation);
    if (change === 'cancelled') controller.abort();
    if (change === 'different credentials')
      scope.connection.gitToken = 'new-token';
    if (operation.kind === 'removeRelease') operation.confirmation = 'other';
    if (change === 'different draft' && operation.kind === 'edit')
      operation.fields.name = 'Other';
    if (change === 'different snapshot') state.tag.target = 'd'.repeat(40);
    await expect(pending).rejects.toThrow();
    expect(write).not.toHaveBeenCalled();
  });
  it.each([
    [400, 'rejected'],
    [403, 'denied'],
    [404, 'changed'],
    [409, 'changed'],
    [412, 'changed'],
    [422, 'rejected'],
    [429, 'rejected'],
    [204, 'uncertain'],
    [500, 'uncertain'],
    [502, 'uncertain'],
  ] as const)('never retries HTTP %s', async (status, key) => {
    const { save, write } = await ready();
    write.mockReturnValueOnce(new Response(null, { status }));
    await expect(save(edit())).rejects.toMatchObject({
      key: `versionActions.${key}`,
    });
    expect(write).toHaveBeenCalledOnce();
  });
  it('does not retry a connection failure after sending the request', async () => {
    const { save, write } = await ready();
    write.mockImplementationOnce(() => {
      throw new Error('Offline');
    });
    await expect(save(removeRelease)).rejects.toMatchObject({
      key: 'versionActions.uncertain',
    });
    expect(write).toHaveBeenCalledOnce();
  });
  it.each([edit(), removeRelease, removeAsset, addAsset])(
    'blocks resubmission on partial $kind results',
    async (operation) => {
      const { save, write } = await ready();
      write.mockReturnValueOnce(Response.json({}));
      await expect(save(operation)).rejects.toMatchObject({
        key: 'versionActions.uncertain',
      });
      expect(write).toHaveBeenCalledOnce();
    },
  );
});
