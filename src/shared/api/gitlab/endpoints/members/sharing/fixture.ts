import { vi } from 'vitest';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';

export const link = {
  group_id: 9,
  group_name: 'Design',
  group_full_path: 'web/design',
  group_access_level: 20,
  expires_at: '2036-05-10',
};
export const invitee = {
  id: 13,
  name: 'Support',
  full_path: 'platform/support',
};
export const group = {
  id: 8,
  name: 'Product',
  full_path: 'platform',
  parent_id: null,
  shared_with_groups: [link],
};
export const permissions = (access_level: number) => ({
  permissions: { group_access: { access_level } },
});
export const project = {
  id: 17,
  name: 'App',
  path_with_namespace: 'platform/app',
  shared_with_groups: [link],
  ...permissions(50),
};
export const other = {
  id: 70,
  name: 'Tools',
  path_with_namespace: 'web/tools',
  ...permissions(40),
};

export function setup() {
  const controller = new AbortController();
  const connection: GitLabConnection = {
    id: 'account',
    provider: 'gitlab',
    gitlabUrl: 'https://example.test',
    gitToken: 'fixture',
  };
  const reads: Record<string, unknown> = structuredClone({
    '/user': { id: 1 },
    '/projects/17': project,
    '/projects/70': other,
    '/groups/8': group,
    '/groups/8/members/all/1': { id: 1, access_level: 50 },
    '/groups/9': { id: 9, name: 'Design', full_path: 'web/design' },
    '/groups/13': invitee,
    '/groups/13/members/all/1': { id: 1, access_level: 10 },
    '/projects/17/share_locations': [invitee],
    '/groups': [invitee],
  });
  const write = vi.fn(() => new Response(null, { status: 204 }));
  const fetch = vi.fn(async (url: string, options: RequestInit) => {
    if (options.method && options.method !== 'GET') return write();
    const path = url.split('/api/v4')[1].split('?')[0];
    const response = reads[path];
    return response instanceof Response ? response : Response.json(response);
  });
  vi.stubGlobal('fetch', fetch);
  return {
    connection,
    controller,
    signal: controller.signal,
    reads,
    fetch,
    write,
  };
}
