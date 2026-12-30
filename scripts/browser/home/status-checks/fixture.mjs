export const host = 'status-checks.example.test';
export const endpoint = '/projects/77/external_status_checks';
const project = {
  id: 77,
  name: 'Portal',
  path: 'portal',
  path_with_namespace: 'platform/portal',
  web_url: 'https://' + host + '/platform/portal',
  visibility: 'private',
  default_branch: 'main',
  merge_method: 'merge',
  only_allow_merge_if_all_status_checks_passed: true,
};
const branches = [
  { id: 4, name: 'main' },
  { id: 7, name: 'release/*', inherited: true },
];
export const state = {
  writes: [],
  services: [
    {
      id: 1,
      project_id: 77,
      name: 'Compliance',
      external_url: 'https://compliance.example.test/hidden?secret=fake',
      hmac: true,
      protected_branches: [branches[0]],
    },
    {
      id: 2,
      project_id: 77,
      name: 'Quality gate',
      external_url: 'https://quality.example.test/gate',
      hmac: false,
      protected_branches: [],
    },
    {
      id: 3,
      project_id: 77,
      name: 'Legacy',
      external_url: 'https://legacy.example.test/hidden',
      protected_branches: [],
    },
  ],
  available: true,
  level: 40,
  ignore: false,
  gate: undefined,
  invalid: false,
  branchError: false,
};
function access() {
  const subject = {
    id: 'gid://gitlab/Project/77',
    fullPath: project.path_with_namespace,
    archived: false,
    markedForDeletion: false,
    isSelfDeletionInProgress: false,
    isSelfDeletionScheduled: false,
    userPermissions: {
      edit: true,
      adminProject: true,
      administrator: false,
      adminAllResources: false,
      rename: true,
      archive: false,
      delete: false,
    },
    maxAccessLevel: { integerValue: state.level },
    external: { available: state.available },
  };
  return {
    data: {
      currentUser: { id: 'gid://gitlab/User/42' },
      subject,
      project: subject,
    },
  };
}
export async function respond(request) {
  const url = new URL(request.url());
  const path = decodeURIComponent(url.pathname.split('/api/v4')[1] ?? '');
  const method = request.method();
  const json = (data, status = 200) =>
    request.respond({
      status,
      contentType: 'application/json',
      body: status === 204 ? '' : JSON.stringify(data),
    });
  if (url.pathname.endsWith('/api/graphql')) return json(access());
  if (path === '/user')
    return json({ id: 42, name: 'Tester', username: 'tester' });
  if (path === '/markdown') return json({ html: '' });
  if (method === 'GET') {
    if (path === '/projects/77') return json(project);
    if (path.endsWith('/groups'))
      return json([
        {
          id: 8,
          name: 'Platform',
          path: 'platform',
          full_path: 'platform',
          parent_id: null,
          visibility: 'private',
        },
      ]);
    if (path.endsWith('projects')) return json([project]);
    if (path.endsWith('/protected_branches'))
      return json(branches, state.branchError ? 403 : 200);
    if (path === endpoint) return json(state.services);
    return json([]);
  }
  const body = JSON.parse(request.postData() || '{}');
  // Never include private values in the test report, even for fixture URLs.
  const { shared_secret, external_url, ...visible } = body;
  state.writes.push([
    method,
    path,
    {
      ...visible,
      ...(shared_secret !== undefined && {
        keyReceived: shared_secret === 'fixture-only',
      }),
      ...(external_url !== undefined && {
        urlReceived: external_url === 'http://audit.example.test/hidden',
      }),
    },
  ]);
  if (!path.startsWith(endpoint)) return json({}, 400);
  if (state.gate) await state.gate.promise;
  if (state.invalid) return json({ message: 'hidden private URL' }, 422);
  const id = Number(path.split('/').at(-1)) || 12;
  const initial = state.services.find((item) => item.id === id);
  const service = {
    id,
    project_id: 77,
    name: body.name ?? initial?.name,
    external_url: external_url ?? initial?.external_url,
    hmac: !!(initial?.hmac || shared_secret),
    protected_branches: body.protected_branch_ids
      ? branches.filter((branch) =>
          body.protected_branch_ids.includes(branch.id),
        )
      : (initial?.protected_branches ?? []),
  };
  if (!state.ignore) {
    state.services = state.services.filter((item) => item.id !== id);
    if (method !== 'DELETE') state.services.push(service);
  }
  return json(
    service,
    method === 'DELETE' ? 204 : method === 'POST' ? 201 : 200,
  );
}
