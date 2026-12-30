import { vi } from 'vitest';
import type { CheckScope } from '../contracts';
export const scope: CheckScope = {
  connection: {
    id: 'acct',
    provider: 'gitlab',
    gitlabUrl: 'https://git.example',
    gitToken: 'fixture',
  },
  id: 7,
  fullPath: 'team/app',
};
export const signal = new AbortController().signal;
export const path = '/projects/7/external_status_checks';
export const main = { id: 4, name: 'main' };
export const release = { id: 5, name: 'release/*' };
export function fixture() {
  const state = {
    actor: 'gid://gitlab/User/41',
    id: scope.id,
    fullPath: scope.fullPath,
    level: 40,
    admin: false,
    edit: true,
    pending: false,
    archived: false,
    available: true,
    branches: [
      { ...release, inherited: true },
      { ...main, inherited: false },
    ],
    services: [
      {
        id: 11,
        name: 'QA',
        project_id: 7,
        external_url: 'https://host.example:8082/private?key=hidden',
        hmac: true,
        protected_branches: [{ ...main, project_id: 7 }],
      },
    ] as Record<string, unknown>[],
    before: () => {},
    after: () => {},
    ignore: false,
    branchStatus: 0,
    readStatus: 0,
    writeStatus: 0,
  };
  const writes: {
    body: unknown;
    path: string;
    method: string;
    redirect?: string;
  }[] = [];
  function access() {
    return {
      currentUser: { id: state.actor },
      project: {
        id: `gid://gitlab/Project/${state.id}`,
        fullPath: state.fullPath,
        archived: state.archived,
        markedForDeletion: state.pending,
        userPermissions: {
          adminProject: state.edit,
          adminAllResources: state.admin,
        },
        maxAccessLevel: { integerValue: state.level },
        external: { available: state.available },
      },
    };
  }
  function read(path: string) {
    if (path.endsWith('protected_branches'))
      return Response.json(state.branches, {
        status: state.branchStatus || 200,
      });
    state.before();
    return Response.json(state.services, { status: state.readStatus || 200 });
  }
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const uri = new URL(url, 'https://git.example');
    if (uri.pathname.endsWith('/api/graphql'))
      return Response.json({ data: access() });
    const path = uri.pathname.split('/api/v4')[1];
    const method = init.method ?? 'GET';
    if (method === 'GET') return read(path);
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    writes.push({ body, method, path, redirect: init.redirect });
    if (state.writeStatus) {
      if (state.writeStatus === -1) throw new Error('hidden server URL');
      return Response.json(
        { message: 'hidden server URL' },
        { status: state.writeStatus },
      );
    }
    const initial = state.services.find(
      (item) => item.id === Number(path.split('/').at(-1)),
    );
    const item = {
      id: initial?.id ?? 32,
      project_id: 7,
      name: body?.name ?? initial?.name,
      external_url: body?.external_url ?? initial?.external_url,
      hmac: !!(initial?.hmac || body?.shared_secret),
      protected_branches: body?.protected_branch_ids
        ? state.branches.filter((branch) =>
            body.protected_branch_ids.includes(branch.id),
          )
        : (initial?.protected_branches ?? []),
    };
    if (!state.ignore) {
      state.services = state.services.filter((other) => other !== initial);
      if (method !== 'DELETE') state.services.push(item);
    }
    state.after();
    if (method === 'DELETE') return new Response(null, { status: 204 });
    return Response.json(item, { status: method === 'POST' ? 201 : 200 });
  });
  vi.stubGlobal('fetch', fetch);
  return { fetch, writes, state };
}
