export const host = 'settings.example.test';
export const state = { writes: [], canDelete: true };
const project = {
  id: 77,
  name: 'Portal',
  path: 'portal',
  path_with_namespace: 'platform/portal',
  visibility: 'private',
  description: 'Internal portal for the Platform team',
  web_url: 'https://' + host + '/platform/portal',
  avatar_url: null,
  topics: ['product', 'frontend'],
  default_branch: 'main',
  merge_method: 'merge',
  squash_option: 'default_on',
  remove_source_branch_after_merge: true,
  only_allow_merge_if_pipeline_succeeds: true,
  only_allow_merge_if_all_status_checks_passed: false,
  auto_devops_enabled: false,
  ci_config_path: '.gitlab-ci.yml',
  repository_access_level: 'private',
  merge_requests_access_level: 'private',
  pages_access_level: 'private',
  package_registry_access_level: 'private',
  merge_commit_template: null,
};
const group = {
  id: 8,
  name: 'Platform',
  path: 'platform',
  full_path: 'platform',
  parent_id: null,
  description: 'Platform team',
  visibility: 'private',
  avatar_url: null,
  default_branch: 'main',
  require_two_factor_authentication: false,
  two_factor_grace_period: 24,
  enabled_git_access_protocol: 'all',
  shared_runners_setting: 'enabled',
  project_creation_level: 'maintainer',
};
function access(path) {
  const isGroup = path === group.full_path;
  return {
    data: {
      currentUser: {
        id: 'gid://gitlab/User/42',
        starredProjects: { nodes: [], pageInfo: { hasNextPage: false } },
      },
      subject: {
        id: isGroup ? 'gid://gitlab/Group/8' : 'gid://gitlab/Project/77',
        fullPath: path,
        archived: false,
        markedForDeletion: false,
        isSelfDeletionScheduled: false,
        isSelfDeletionInProgress: false,
        userPermissions: {
          edit: true,
          rename: true,
          transfer: true,
          archive: true,
          delete: state.canDelete,
          createProject: true,
          administrator: false,
        },
        subgroupCreationLevel: 'owner',
        maxAccessLevel: { integerValue: 50 },
      },
    },
  };
}
export function respond(request) {
  const url = new URL(request.url());
  const path = decodeURIComponent(url.pathname.split('/api/v4')[1] ?? '');
  const reply = (data) =>
    request.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(data),
    });
  if (url.pathname.endsWith('/api/graphql'))
    return reply(
      access(JSON.parse(request.postData() || '{}').variables?.path),
    );
  if (path === '/user')
    return reply({ id: 42, username: 'testrunner', name: 'Test runner' });
  if (path === '/markdown') return reply({ html: '' });
  if (request.method() !== 'GET') state.writes.push([request.method(), path]);
  if (path === '/projects/77') return reply(project);
  if (path.endsWith('projects')) return reply([project]);
  if (path === '/groups/8' || path === '/groups/platform') return reply(group);
  if (path.endsWith('/groups')) return reply([group]);
  return reply([]);
}
