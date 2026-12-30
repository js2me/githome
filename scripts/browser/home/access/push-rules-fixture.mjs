export const host = 'push-rules.example.test';
const project = {
  id: 77,
  name: 'Portal',
  path: 'portal',
  path_with_namespace: 'platform/portal',
  web_url: 'https://' + host + '/platform/portal',
  visibility: 'private',
  default_branch: 'main',
  merge_method: 'merge',
};
const group = {
  id: 8,
  name: 'Platform',
  path: 'platform',
  full_path: 'platform',
  parent_id: null,
  visibility: 'private',
  description: 'Team',
};
const defaults = {
  id: 321,
  created_at: '2026-11-30T14:00:00Z',
  deny_delete_tag: false,
  member_check: false,
  prevent_secrets: true,
  max_file_size: 25,
  commit_committer_check: null,
  commit_committer_name_check: false,
  reject_unsigned_commits: true,
  reject_non_dco_commits: null,
  commit_message_regex: null,
  commit_message_negative_regex: null,
  branch_name_regex: null,
  author_email_regex: null,
  file_name_regex: null,
};
export const state = {
  writes: [],
  available: true,
  level: 40,
  gate: undefined,
  ignore: false,
  invalid: false,
  project: { ...defaults, project_id: project.id },
  group: null,
};
function access(variables) {
  const root = variables.path === group.full_path;
  const available = { available: true };
  const license = {
    fullPath: variables.path,
    push: { available: state.available },
    commit_committer_check: available,
    commit_committer_name_check: available,
    reject_unsigned_commits: available,
    reject_non_dco_commits: available,
  };
  const subject = {
    id: root ? 'gid://gitlab/Group/8' : 'gid://gitlab/Project/77',
    fullPath: variables.path,
    archived: false,
    markedForDeletion: false,
    isSelfDeletionInProgress: false,
    isSelfDeletionScheduled: false,
    userPermissions: {
      read: true,
      edit: !root,
      rename: !root,
      archive: false,
      delete: false,
      createProject: false,
      administrator: false,
      adminAllResources: false,
    },
    maxAccessLevel: { integerValue: state.level },
    subgroupCreationLevel: 'owner',
    ...(root ? { parent: null } : license),
  };
  return {
    data: {
      currentUser: { id: 'gid://gitlab/User/42' },
      subject,
      ...(root && { license }),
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
      headers: { Date: 'Wed, 30 Dec 2026 12:00:00 GMT' },
    });
  const body = JSON.parse(request.postData() || '{}');
  if (url.pathname.endsWith('/api/graphql'))
    return json(access(body.variables ?? {}));
  if (path === '/user')
    return json({ id: 42, name: 'Tester', username: 'tester' });
  if (path === '/markdown') return json({ html: '' });
  if (path && method !== 'GET') {
    state.writes.push([
      method,
      path,
      body,
      request.headers()['if-unmodified-since'],
    ]);
    if (state.gate) await state.gate.promise;
    if (state.invalid) return json({ message: 'Invalid pattern' }, 422);
  }
  if (path === '/projects/77') return json(project);
  if (path === '/groups/8' || path === '/groups/platform') return json(group);
  if (path.endsWith('/groups')) return json([group]);
  if (path.endsWith('projects')) return json([project]);
  if (!path.endsWith('/push_rule')) return json([]);
  const key = path.startsWith('/groups/') ? 'group' : 'project';
  if (method === 'GET') {
    if (key === 'group' && !state[key])
      return json({ message: '404 Not Found' }, 404);
    return json(state[key]);
  }
  if (method === 'DELETE') {
    if (!state.ignore) state[key] = null;
    return json(null, 204);
  }
  const value = { ...(state[key] ?? defaults), ...body };
  if (key === 'project') value.project_id = 77;
  if (!state.ignore) state[key] = value;
  return json(value, method === 'POST' ? 201 : 200);
}
