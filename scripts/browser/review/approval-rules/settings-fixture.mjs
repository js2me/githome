export const host = 'approval-settings.example.test';
export const project = {
  id: 77,
  name: 'Portal',
  path: 'portal',
  path_with_namespace: 'platform/portal',
  web_url: 'https://' + host + '/platform/portal',
  visibility: 'private',
  default_branch: 'main',
  merge_method: 'merge',
  squash_option: 'default_off',
};
export const group = {
  id: 8,
  name: 'Platform',
  path: 'platform',
  full_path: 'platform',
  parent_id: null,
  visibility: 'private',
  description: 'Team',
  require_sha_for_merge: false,
};
const users = [
  {
    id: 1,
    name: 'Ada Lovelace',
    username: 'ada',
    state: 'active',
    access_level: 40,
  },
  {
    id: 2,
    name: 'Grace Hopper',
    username: 'grace',
    state: 'active',
    access_level: 30,
  },
];
const groups = [{ id: 9, name: 'Research', full_path: 'platform/research' }];
const refs = [
  { id: 7, name: 'main', inherited: false },
  { id: 21, name: 'release/*', inherited: true },
];
const setting = (value, source = null) => ({
  value,
  locked: !!source,
  inherited_from: source,
  enforced_by_policy: false,
});
const policy = (group) => ({
  allow_author_approval: setting(true),
  allow_committer_approval: group ? setting(true) : setting(false, 'group'),
  allow_overrides_to_approver_list_per_merge_request: setting(true),
  require_password_to_approve: setting(false),
  require_reauthentication_to_approve: setting(false),
  retain_approvals_on_push: setting(group),
  selective_code_owner_removals: setting(false),
});
const rule = (id, name, people = []) => ({
  id,
  name,
  approvals_required: 1,
  users: people,
  groups: [],
  eligible_approvers: people,
  contains_hidden_groups: false,
  report_type: null,
  rule_type: people.length ? 'regular' : 'any_approver',
  protected_branches: [],
  applies_to_all_protected_branches: false,
});
const projectRules = [
  rule(1, 'Review', users),
  { ...rule(2, 'Private', users), contains_hidden_groups: true },
  { ...rule(3, 'Code owners'), rule_type: 'code_owner' },
];
const groupRules = [
  {
    ...rule(4, 'Team approval', users),
    applies_to_all_protected_branches: true,
  },
];
export const state = {
  writes: [],
  available: true,
  allowed: true,
  feature: true,
  projectRules,
  groupRules,
  project: policy(false),
  group: policy(true),
  ignore: false,
  gate: undefined,
};
function access(query, variables) {
  const root = variables.path === 'platform';
  const license = {
    fullPath: variables.path,
    approvals: { available: state.available },
    multiple: { available: true },
  };
  const subject = {
    id: root ? 'gid://gitlab/Group/8' : 'gid://gitlab/Project/77',
    fullPath: variables.path,
    archived: false,
    markedForDeletion: false,
    isSelfDeletionScheduled: false,
    isSelfDeletionInProgress: false,
    userPermissions: {
      edit: true,
      rename: true,
      visibility: true,
      adminAllResources: false,
    },
    maxAccessLevel: { integerValue: root ? 50 : 40 },
    ...(root ? { parent: null } : license),
  };
  if (query.includes('ApprovalSettingsAccess'))
    subject.userPermissions.edit = state.allowed;
  return {
    data: {
      subject,
      currentUser: { id: 'gid://gitlab/User/42' },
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
      headers: { Date: 'Wed, 30 Dec 2026 10:00:00 GMT' },
    });
  const body = JSON.parse(request.postData() || '{}');
  if (url.pathname.endsWith('/api/graphql'))
    return json(access(body.query, body.variables ?? {}));
  if (path === '/user')
    return json({ id: 42, name: 'Tester', username: 'tester' });
  if (path === '/markdown') return json({ html: '' });
  const root = path.startsWith('/groups/8/');
  const settings = root ? state.group : state.project;
  const rules = root ? groupRules : projectRules;
  if (path && method !== 'GET') {
    state.writes.push([method, path, body]);
    if (state.gate) await state.gate.promise;
  }
  if (path === '/projects/77') return json(project);
  if (path === '/groups/8' || path === '/groups/platform') return json(group);
  if (path.endsWith('projects')) return json([project]);
  if (path === '/groups/9') return json(groups[0]);
  if (path.endsWith('/groups')) return json(groups);
  if (path.endsWith('/merge_request_approval_setting')) {
    if (method === 'PUT' && !state.ignore) {
      for (const [key, value] of Object.entries(body))
        settings[key].value = value;
      settings.require_password_to_approve.value =
        settings.require_reauthentication_to_approve.value;
    }
    return json(settings);
  }
  if (path === '/groups/8/members' || path === '/projects/77/members/all')
    return json(users);
  if (path === '/projects/77/protected_branches') return json(refs);
  const match = /\/approval_rules(?:\/(\d+))?$/.exec(path);
  if (!match) return json([]);
  if (root && !state.feature) return json({}, 404);
  const id = Number(match[1]);
  if (method === 'GET')
    return json(id ? rules.find((item) => item.id === id) : rules);
  if (method === 'DELETE') {
    if (root || !request.headers()['if-unmodified-since']) return json({}, 403);
    rules.splice(
      rules.findIndex((item) => item.id === id),
      1,
    );
    return json(null, 204);
  }
  const old = rules.find((item) => item.id === id);
  const next = old ?? rule(12, body.name);
  next.rule_type =
    body.user_ids?.length || body.group_ids?.length
      ? 'regular'
      : 'any_approver';
  next.name = body.name;
  next.approvals_required = body.approvals_required;
  next.users = users.filter((user) => body.user_ids.includes(user.id));
  next.groups = groups.filter((group) => body.group_ids.includes(group.id));
  next.eligible_approvers = users;
  next.applies_to_all_protected_branches =
    root || body.applies_to_all_protected_branches;
  next.protected_branches = refs.filter(
    (item) => root || body.protected_branch_ids.includes(item.id),
  );
  if (!old) rules.push(next);
  return json(next, old ? 200 : 201);
}
