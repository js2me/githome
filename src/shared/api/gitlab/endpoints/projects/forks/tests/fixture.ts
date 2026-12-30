import { vi } from 'vitest';
import type { ForkChange, ForkScope } from '../contracts';

export const scope: ForkScope = {
  connection: {
    id: 'a',
    provider: 'gitlab',
    gitlabUrl: 'https://git.example',
    gitToken: 'mock',
  },
  id: 7,
  fullPath: 'alice/demo',
};
export const signal = new AbortController().signal;
export const sync: ForkChange = { type: 'sync', confirmed: true };
export const detach: ForkChange = {
  type: 'detach',
  confirmation: scope.fullPath,
};
export const update: ForkChange = {
  type: 'default',
  self: true,
  confirmed: true,
};
export const upstream = {
  id: 8,
  path_with_namespace: 'team/demo',
  default_branch: 'stable',
};
const subject = (id: number, fullPath: string) => ({
  id: `gid://gitlab/Project/${id}`,
  fullPath,
  archived: false,
  markedForDeletion: false,
});
export const project = {
  id: scope.id,
  name: 'Demo',
  path: 'demo',
  path_with_namespace: scope.fullPath,
  archived: false,
  visibility: 'private',
  web_url: 'https://git.example/alice/demo',
  default_branch: 'main',
  import_status: 'finished',
  forks_count: 0,
} as const;

export function fixture() {
  const state = {
    actor: 'gid://gitlab/User/42',
    id: 7,
    fullPath: scope.fullPath,
    level: 50,
    sourceId: 8,
    sourcePath: upstream.path_with_namespace,
    role: {
      adminProject: true,
      removeForkProject: true,
      pushCode: true,
      adminAllResources: false,
    },
    archived: false,
    pending: false,
    linked: true,
    hidden: false,
    allowed: true,
    self: false,
    importStatus: 'finished',
    count: 0,
    ahead: 2 as number | null,
    behind: 3 as number | null,
    busy: false,
    conflict: false,
    details: true,
    sourceSha: 'a'.repeat(40),
    targetSha: 'b'.repeat(40),
    canPush: true,
    protected: true,
    namespace: 'alice',
    errors: [] as string[],
    reply: true,
    ignore: false,
    status: 0,
    after: false,
    failVerify: false,
    updateSha: false,
    validBranch: true,
    before: () => {},
  };
  const writes: {
    method: string;
    path: string;
    body: unknown;
    date: string | null;
    redirect?: string;
  }[] = [];
  const current = () => ({
    ...project,
    id: state.id,
    path_with_namespace: state.fullPath,
    archived: state.archived,
    forks_count: state.count,
    import_status: state.importStatus,
    ...(state.linked && {
      mr_default_target_self: state.self,
      ...(!state.hidden && { forked_from_project: upstream }),
    }),
  });
  function read(path: string) {
    if (path === '/projects/7')
      return Response.json(current(), {
        headers: { Date: 'Sun, 01 Dec 2024 18:00:01 GMT' },
      });
    if (path.includes('branches/')) {
      const upstream = path.startsWith('/projects/8/');
      const name = decodeURIComponent(path.split('/branches/')[1]);
      return Response.json({
        name: state.validBranch ? name : 'changed',
        protected: state.protected,
        can_push: state.canPush,
        default: name === 'stable' || name === 'main',
        commit: { id: upstream ? state.sourceSha : state.targetSha },
      });
    }
    throw new Error(path);
  }
  function graph(query: string) {
    const currentUser = { id: state.actor };
    const main = subject(state.id, state.fullPath);
    const remote = subject(state.sourceId, state.sourcePath);
    if (query.includes('ProjectManagement'))
      return {
        subject: {
          ...main,
          markedForDeletion: state.pending,
          userPermissions: { fork: state.allowed },
        },
      };
    if (query.includes('ForkLinkSource'))
      return {
        currentUser,
        project: {
          ...remote,
          visibility: 'private',
          userPermissions: { forkProject: state.allowed },
          forkTargets: {
            nodes: [{ fullPath: state.namespace }],
            pageInfo: { hasNextPage: false },
          },
        },
      };
    return {
      currentUser,
      project: {
        ...main,
        archived: state.archived,
        markedForDeletion: state.pending,
        isForked: state.linked,
        userPermissions: state.role,
        maxAccessLevel: { integerValue: state.level },
        mergeRequestsDefaultTargetSelf: state.self,
        defaultMergeRequestTarget: state.self ? main : remote,
        forkedFrom:
          state.linked && !state.hidden
            ? { ...remote, repository: { rootRef: 'stable' } }
            : null,
        forkDetails: state.details
          ? {
              ahead: state.ahead,
              behind: state.behind,
              isSyncing: state.busy,
              hasConflicts: state.conflict,
            }
          : null,
      },
    };
  }
  function syncResponse() {
    if (state.updateSha) {
      state.targetSha = state.ahead ? 'e'.repeat(40) : state.sourceSha;
      state.behind = 0;
    }
    return Response.json({
      data: {
        projectSyncFork: {
          errors: state.errors,
          details: state.reply
            ? { isSyncing: !state.errors.length, hasConflicts: false }
            : null,
        },
      },
    });
  }
  function write(path: string, method: string, body: Record<string, unknown>) {
    if (state.status) return Response.json({}, { status: state.status });
    if (path === '/api/graphql') return syncResponse();
    if (method === 'DELETE') {
      if (!state.ignore) state.linked = false;
      return new Response(null, { status: 204 });
    }
    if (method === 'PUT') {
      if (!state.ignore) state.self = !!body.mr_default_target_self;
      return Response.json(current());
    }
    if (path === '/projects/7/fork/8') {
      if (!state.ignore) state.linked = true;
      return Response.json(current(), { status: 201 });
    }
    if (path === '/projects/7/fork')
      return Response.json(
        {
          ...project,
          id: 10,
          path_with_namespace: 'demo/demo',
          forked_from_project: project,
        },
        { status: 201 },
      );
    throw new Error(`Unexpected write ${path}`);
  }
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const uri = new URL(url, 'https://git.example');
    const gql = uri.pathname.endsWith('/api/graphql');
    const path = gql ? '/api/graphql' : uri.pathname.split('/api/v4')[1];
    const method = init.method ?? 'GET';
    const body = JSON.parse(String(init.body ?? '{}'));
    if (state.after && state.failVerify)
      return Response.json({}, { status: 403 });
    if (method === 'GET' || (gql && body.query.startsWith('query'))) {
      state.before();
      return gql ? Response.json({ data: graph(body.query) }) : read(path);
    }
    state.after = true;
    writes.push({
      method,
      path,
      body,
      date: new Headers(init.headers).get('If-Unmodified-Since'),
      redirect: init.redirect,
    });
    return write(path, method, body);
  });
  vi.stubGlobal('fetch', fetch);
  return { state, writes, fetch };
}
