import { host, respond as resource } from '../navigation/fixture.mjs';
export { host } from '../navigation/fixture.mjs';
const render = (input) =>
  input
    .replaceAll('%{project_path}', 'platform/portal')
    .replaceAll('%{default_branch}', 'main')
    .replaceAll('%{project_id}', '77');
function badge(id, name, group = false, props = {}) {
  const raw = {
    id,
    name,
    kind: group ? 'group' : 'project',
    link_url: 'https://' + host + '/%{project_path}',
    image_url: 'https://images.example.test/status.svg?p=%{project_id}',
    ...props,
  };
  return {
    ...raw,
    rendered_link_url: render(raw.link_url),
    rendered_image_url: render(raw.image_url),
  };
}
export const state = {
  level: 50,
  writes: [],
  reads: [],
  previews: [],
  project: [
    badge(1, 'Build status'),
    badge(2, null),
    badge(3, 'Old URL', false, {
      image_url: 'https://images.example.test/legacy.svg?token=hidden_example',
    }),
  ],
  group: [
    badge(7, 'Shared quality', true),
    badge(8, 'Coverage · ' + 'quality'.repeat(13), true),
  ],
};
const user = {
  id: 'gid://gitlab/User/42',
  starredProjects: { nodes: [], pageInfo: { hasNextPage: false } },
};
function subject(group) {
  const edit = state.level >= (group ? 50 : 40);
  return {
    id: group ? 'gid://gitlab/Group/8' : 'gid://gitlab/Project/77',
    fullPath: group ? 'platform' : 'platform/portal',
    archived: false,
    markedForDeletion: false,
    isSelfDeletionScheduled: false,
    isSelfDeletionInProgress: false,
    maxAccessLevel: { integerValue: state.level },
    subgroupCreationLevel: 'owner',
    userPermissions: {
      read: true,
      adminAllResources: false,
      edit,
      rename: edit,
      transfer: edit,
      delete: edit,
      archive: edit,
      createProject: edit,
      administrator: false,
    },
    ...(!group && { owner: subject(true) }),
  };
}
export function respond(request) {
  const url = new URL(request.url());
  const path = url.pathname.split('/api/v4')[1] ?? '';
  const method = request.method();
  const body = request.postData() ? JSON.parse(request.postData()) : undefined;
  const reply = (data, status = 200, headers = {}) =>
    request.respond({
      status,
      contentType: 'application/json',
      headers,
      body: data === undefined ? '' : JSON.stringify(data),
    });
  if (
    url.pathname.endsWith('/api/graphql') &&
    /BadgesAccess|ProjectManagement|GroupManagement/.test(body.query)
  )
    return reply({
      data: {
        currentUser: user,
        subject: subject(body.variables.path === 'platform'),
      },
    });
  const match = path.match(
    /^\/(groups\/8|projects\/77)\/badges(?:\/(\d+|render))?$/,
  );
  if (!match) return resource(request);
  const group = match[1] === 'groups/8';
  const local = group ? state.group : state.project;
  if (method === 'GET') {
    if (match[2] === 'render') {
      const link_url = url.searchParams.get('link_url');
      const image_url = url.searchParams.get('image_url');
      state.previews.push({ link_url, image_url });
      return reply({
        link_url,
        image_url,
        rendered_link_url: render(link_url),
        rendered_image_url: render(image_url),
      });
    }
    state.reads.push(url.href);
    const page = Number(url.searchParams.get('page'));
    const rows = group ? [...local] : [...local, ...state.group];
    const count = url.searchParams.get('per_page') === '4' ? 4 : 3;
    return reply(rows.slice((page - 1) * count, page * count), 200, {
      'X-Page': String(page),
      'X-Total-Pages': String(Math.ceil(rows.length / count)),
    });
  }
  state.writes.push([method, path, body]);
  if (method === 'POST' && !match[2]) {
    const result = badge(group ? 92 : 91, body.name, group, body);
    local.push(result);
    return reply(result, 201);
  }
  const index = local.findIndex((item) => item.id === Number(match[2]));
  const item = local[index];
  if (!item) return reply({}, 404);
  if (method === 'PUT') {
    local[index] = badge(item.id, item.name, group, { ...item, ...body });
    return reply(local[index]);
  }
  if (method === 'DELETE') {
    local.splice(index, 1);
    return reply(undefined, 204);
  }
  return reply({}, 400);
}
