export const host = 'gitlab-email.example.test';
const project = {
  id: 77,
  name: 'Portal',
  path: 'portal',
  path_with_namespace: 'team/platform/portal',
  namespace: { kind: 'group' },
  web_url: 'https://' + host + '/team/platform/portal',
  visibility: 'private',
  default_branch: 'main',
};
const group = {
  id: 8,
  name: 'Platform',
  path: 'platform',
  full_path: 'team/platform',
  parent_id: 4,
  visibility: 'private',
  description: 'Team',
};
const common = {
  new_merge_request: null,
  push_to_merge_request: false,
  change_reviewer_merge_request: true,
  reassign_merge_request: false,
  merge_when_pipeline_succeeds: null,
  merge_merge_request: true,
  close_merge_request: null,
  reopen_merge_request: null,
  failed_pipeline: null,
  fixed_pipeline: false,
  success_pipeline: true,
  service_account_failed_pipeline: false,
  service_account_fixed_pipeline: true,
  service_account_success_pipeline: null,
  new_issue: null,
  reopen_issue: null,
  close_issue: null,
  reassign_issue: null,
  issue_due: null,
  new_release: false,
  new_note: true,
  moved_project: null,
};
const projectEvents = {
  ...common,
  approver: null,
  unknown_key: 'secret-token',
  notification_email: 'hidden@example.test',
};
export const state = {
  actor: 42,
  level: 'global',
  group: 'global',
  root: 'participating',
  available: true,
  gate: undefined,
  ignore: false,
  invalid: false,
  projectEvents,
  groupEvents: { ...common, new_epic: null },
  requests: [],
  writes: [],
  muted: false,
};
const context = (variables) => {
  const root = variables.path === group.full_path;
  const ancestor = {
    id: 'gid://gitlab/Group/4',
    fullPath: 'team',
    emailsEnabled: true,
  };
  const subgroup = {
    id: 'gid://gitlab/Group/8',
    fullPath: 'team/platform',
    parent: ancestor,
    emailsEnabled: !state.muted,
  };
  const subject = {
    ...(root
      ? subgroup
      : {
          id: 'gid://gitlab/Project/77',
          fullPath: project.path_with_namespace,
          parent: subgroup,
        }),
    archived: false,
    markedForDeletion: false,
    isSelfDeletionInProgress: false,
    isSelfDeletionScheduled: false,
    userPermissions: {
      edit: false,
      rename: false,
      archive: false,
      delete: false,
      createProject: false,
      administrator: false,
    },
    maxAccessLevel: { integerValue: 10 },
    subgroupCreationLevel: 'owner',
  };
  return {
    data: { currentUser: { id: 'gid://gitlab/User/' + state.actor }, subject },
  };
};
export async function respond(request) {
  const url = new URL(request.url());
  const path = decodeURIComponent(url.pathname.split('/api/v4')[1] ?? '');
  const method = request.method();
  const json = (data, status = 200) =>
    request.respond({
      status,
      contentType: 'application/json',
      body: JSON.stringify(data),
    });
  const body = JSON.parse(request.postData() || '{}');
  if (url.pathname.endsWith('/api/graphql'))
    return json(context(body.variables ?? {}));
  if (path === '/user')
    return json({ id: 42, name: 'Tester', username: 'tester' });
  if (path === '/markdown') return json({ html: '' });
  if (path === '/projects/77') return json(project);
  if (path === '/groups/8' || path === '/groups/team/platform')
    return json(group);
  if (path.endsWith('/groups')) return json([group]);
  if (path.endsWith('projects')) return json([project]);
  if (!path.endsWith('/notification_settings')) return json([]);
  state.requests.push(path);
  if (!state.available) return json({ message: 'hidden@example.test' }, 403);
  if (path === '/groups/4/notification_settings')
    return json({ level: state.root });
  const key = path.startsWith('/groups/') ? 'group' : 'level';
  const events = key === 'group' ? state.groupEvents : state.projectEvents;
  if (method !== 'GET') {
    state.writes.push([method, path, body]);
    if (state.gate) await state.gate.promise;
    if (state.invalid)
      return json({ message: 'secret-token hidden@example.test' }, 422);
    if (!state.ignore) {
      if (body.level) state[key] = body.level;
      else Object.assign(events, body);
    }
  }
  return json({
    level: state[key],
    notification_email: 'hidden@example.test',
    ...(state[key] === 'custom' && { events }),
  });
}
