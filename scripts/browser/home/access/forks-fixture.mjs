export const site = 'forks.example.test';
const upstream = {
  id: 99,
  path_with_namespace: 'team/portal',
  default_branch: 'stable',
  visibility: 'private',
};
const head = (id, fullPath) => ({
  id: 'gid://gitlab/Project/' + id,
  fullPath,
  archived: false,
  markedForDeletion: false,
});
const original = head(99, upstream.path_with_namespace);
const local = head(77, 'platform/portal');
const actor = { id: 'gid://gitlab/User/42' };
const base = {
  id: 77,
  path: 'portal',
  path_with_namespace: local.fullPath,
  name: 'Portal',
  visibility: 'private',
  default_branch: 'main',
  archived: false,
  import_status: 'finished',
  web_url: 'https://' + site + '/' + local.fullPath,
  description: 'Product team',
  merge_method: 'merge',
};
export function fixture() {
  const state = {
    permission: true,
    forked: true,
    self: false,
    syncing: false,
    synced: false,
    canPush: true,
    conflict: false,
    hidden: false,
    behind: 6,
    sourceSha: 'a'.repeat(40),
    targetSha: 'b'.repeat(40),
    gate: null,
    created: null,
    requests: [],
    writes: [],
  };
  const project = () => ({
    ...base,
    forks_count: state.forked ? 2 : 0,
    ...(state.forked && {
      mr_default_target_self: state.self,
      ...(!state.hidden && { forked_from_project: upstream }),
    }),
  });
  async function graph(request) {
    const { query, variables } = JSON.parse(request.postData());
    if (query.includes('mutation')) {
      state.writes.push({ method: 'graphql', input: variables.input });
      const gate = state.gate;
      if (gate) {
        gate.started.resolve();
        await gate.wait.promise;
      }
      state.syncing = true;
      return {
        projectSyncFork: {
          details: { isSyncing: true, hasConflicts: false },
          errors: [],
        },
      };
    }
    if (query.includes('query ForkLinkSource'))
      return {
        currentUser: actor,
        project: {
          ...original,
          userPermissions: { forkProject: true },
          visibility: 'private',
          forkTargets: { nodes: [{ fullPath: 'platform' }] },
        },
      };
    if (
      query.includes('query ProjectForkStatus') ||
      query.includes('query ProjectDefaultMergeTarget')
    ) {
      state.requests.push(variables);
      return {
        currentUser: actor,
        project: {
          ...local,
          isForked: state.forked,
          maxAccessLevel: { integerValue: state.permission ? 50 : 20 },
          userPermissions: {
            pushCode: state.permission,
            removeForkProject: state.permission,
            adminProject: state.permission,
          },
          mergeRequestsDefaultTargetSelf: state.forked ? state.self : null,
          defaultMergeRequestTarget: state.self ? local : original,
          forkedFrom:
            state.forked && !state.hidden
              ? { ...original, repository: { rootRef: 'stable' } }
              : null,
          forkDetails:
            state.forked && !state.hidden
              ? {
                  ahead: state.synced ? 3 : 2,
                  behind: state.synced ? 0 : state.behind,
                  isSyncing: state.syncing,
                  hasConflicts: state.conflict,
                }
              : null,
        },
      };
    }
    return {
      currentUser: actor,
      subject: { ...local, userPermissions: { edit: true, fork: true } },
      project: { ...local, licensedFeatureAvailability: { available: false } },
    };
  }
  const branch = (name) => ({
    name,
    default: name === 'stable' || name === 'main',
    can_push: state.canPush,
    protected: true,
    commit: { id: name === 'stable' ? state.sourceSha : state.targetSha },
  });
  function list(url, headers) {
    const options = Object.fromEntries(url.searchParams);
    state.requests.push(options);
    const row = (id, path, archived) => ({
      ...base,
      id,
      path_with_namespace: path,
      archived,
      last_activity_at: '2026-10-28T12:40:00Z',
      star_count: id - 79,
    });
    const first = row(81, 'anna/portal', false),
      second = row(82, 'design/portal', true);
    if (options.search === 'anna') return [first];
    if (options.archived === 'true') return [second];
    if (options.membership === 'true') return [];
    if (options.page === '2') return [second];
    headers['X-Next-Page'] = '2';
    return [first];
  }
  function write(request, path) {
    const method = request.method();
    const body = JSON.parse(request.postData() || '{}');
    state.writes.push({
      path,
      method,
      body,
      date: request.headers()['if-unmodified-since'],
    });
    if (method === 'PUT') state.self = body.mr_default_target_self;
    if (method === 'DELETE') state.forked = false;
    if (method === 'POST' && path === '/projects/77/fork/99')
      state.forked = true;
    if (method === 'POST' && path === '/projects/77/fork') {
      state.created = {
        ...base,
        ...body,
        id: 89,
        path_with_namespace: 'tester/' + body.path,
        import_status: 'scheduled',
        forked_from_project: project(),
      };
      return state.created;
    }
    return project();
  }
  async function handle(request) {
    const url = new URL(request.url());
    const path = url.pathname.split('/api/v4')[1];
    let data = [],
      status = 200;
    const headers = { Date: 'Wed, 30 Dec 2026 12:00:00 GMT' };
    if (url.pathname.endsWith('/api/graphql'))
      data = { data: await graph(request) };
    if (path === '/user') data = { id: 42, name: 'Tester', username: 'tester' };
    if (path?.endsWith('projects')) data = [project()];
    if (path === '/projects/77') data = project();
    if (path === '/projects/89') data = state.created;
    if (path === '/projects/99') data = { ...base, ...upstream };
    if (path === '/projects/77/forks') data = list(url, headers);
    if (path === '/markdown') data = { html: '<p>Documentation</p>' };
    if (path?.endsWith('/repository/branches'))
      data = ['stable', 'main', 'feature/docs'].map(branch);
    if (path?.includes('/repository/branches/'))
      data = branch(decodeURIComponent(path.split('/repository/branches/')[1]));
    if (path?.endsWith('/repository/compare'))
      data = { commits: [], diffs: [] };
    if (path && path !== '/markdown' && request.method() !== 'GET') {
      data = write(request, path);
      status =
        request.method() === 'DELETE'
          ? 204
          : request.method() === 'POST'
            ? 201
            : 200;
    }
    return request.respond({
      status,
      headers,
      contentType: 'application/json',
      body: status === 204 ? '' : JSON.stringify(data),
    });
  }
  return { state, handle };
}
