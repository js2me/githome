import { vi } from 'vitest';
import type {
  ReleaseAsset,
  RepositoryRelease,
  RepositoryTag,
  Scope,
} from './contracts';
import { inspectVersion } from './read';

export const root = '/projects/77';
export const name = 'release/v2.4+signed';
export const tagPath = `${root}/repository/tags/release%2Fv2.4%2Bsigned`;
export const releasePath = `${root}/releases/release%2Fv2.4%2Bsigned`;
export const linksPath = `${releasePath}/assets/links`;
export const rulesPath = `${root}/protected_tags`;
export const sha = 'a'.repeat(40);
export const asset: ReleaseAsset = {
  id: 11,
  name: 'Linux',
  url: 'https://cdn.example/app.zip',
  link_type: 'package',
  direct_asset_url:
    'https://git.example/team/demo/-/releases/release%2Fv2.4%2Bsigned/downloads/linux.zip',
};
export const release = {
  name: 'November release',
  tag_name: name,
  description: 'Reviewed',
  created_at: '2026-11-05T15:00:00Z',
  released_at: '2026-11-06T12:00:00.177Z',
  author: { id: 80 },
  commit: { id: sha },
  assets: { links: [asset] },
  milestones: [{ id: 15, title: 'November' }],
} satisfies RepositoryRelease;

export function setup(withRelease = true) {
  const controller = new AbortController();
  const signal = controller.signal;
  const scope: Scope = {
    projectId: 77,
    projectPath: 'team/demo',
    name,
    connection: {
      id: 'account',
      provider: 'gitlab',
      gitlabUrl: 'https://git.example',
      gitToken: 'private-fixture',
    },
  };
  const tag: RepositoryTag = {
    name,
    target: 'b'.repeat(40),
    message: 'November',
    protected: false,
    created_at: '2026-11-05T13:00:00Z',
    commit: {
      id: sha,
      short_id: sha.slice(0, 8),
      authored_date: '2026-11-04T13:00:00Z',
    },
    release: withRelease
      ? { tag_name: name, description: release.description }
      : null,
  };
  const project = {
    id: 77,
    path_with_namespace: 'team/demo',
    permissions: { group_access: { access_level: 40 } },
  };
  const current = structuredClone(release);
  const reads: Record<string, unknown> = {
    [root]: project,
    '/user': { id: 80 },
    [tagPath]: tag,
    [releasePath]: withRelease ? current : new Response(null, { status: 404 }),
    [rulesPath]: [
      { name: 'release/*', create_access_levels: [{ access_level: 40 }] },
    ],
  };
  const write = vi.fn(() => new Response(null, { status: 204 }));
  const fetch = vi.fn(async (url: string, options: RequestInit) => {
    if (options.method && options.method !== 'GET') return write();
    const [path, query] = url.split('/api/v4')[1].split('?');
    const page = new URLSearchParams(query).get('page');
    const item = reads[page && page !== '1' ? `${path}?page=${page}` : path];
    if (item instanceof Response) return item.clone();
    return Response.json(item);
  });
  vi.stubGlobal('fetch', fetch);
  return {
    controller,
    scope,
    signal,
    tag,
    project,
    current,
    reads,
    fetch,
    write,
    inspect: () => inspectVersion(scope, signal),
  };
}
