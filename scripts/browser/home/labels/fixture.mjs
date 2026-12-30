import { respond as resource } from '../navigation/fixture.mjs';
export { host } from '../navigation/fixture.mjs';
const label = (id, name, color, description = '', extra = {}) => ({
  id,
  name,
  color,
  description,
  archived: false,
  subscribed: false,
  open_issues_count: id % 5,
  closed_issues_count: id % 2,
  open_merge_requests_count: id % 3,
  ...extra,
});
export const state = {
  writes: [],
  level: 15,
  locked: false,
  project: [
    label(1, 'workflow::review', '#744ec2', 'Waiting for a review', {
      priority: 0,
    }),
    label(2, 'bug', '#d54149', 'An unexpected result', {
      subscribed: true,
      priority: 5,
    }),
    label(3, 'v1.0', '#60768d', 'Past release', { archived: true }),
    label(4, 'documentation', '#206bd2', 'Contributor guide'),
    label(5, 'first contribution', '#20986a'),
  ],
  group: [
    label(11, 'team::design', '#ffce6e', 'Product design reviews'),
    label(12, 'accessibility', '#4680b0', 'Keyboard and touch input'),
    label(
      13,
      'experimental::' + '長い名前'.repeat(10),
      '#f1bafb',
      '<img src=x onerror=alert(1)>',
    ),
  ],
  localSubscriptions: new Set(),
};
function subject(group) {
  return {
    id: group ? 'gid://gitlab/Group/8' : 'gid://gitlab/Project/77',
    fullPath: group ? 'platform' : 'platform/portal',
    archived: false,
    markedForDeletion: false,
    maxAccessLevel: { integerValue: state.level },
    userPermissions: {
      read: true,
      adminAllResources: false,
      createLabel: state.level >= 15,
    },
    ...(group ? {} : { owner: subject(true) }),
  };
}
function identity(query, variables) {
  const group = variables.path === 'platform';
  const currentUser = { id: 'gid://gitlab/User/42' };
  const target = subject(group);
  if (query.includes('LabelLock')) {
    const item = (group ? state.group : state.project).find(
      (item) => item.name === variables.title,
    );
    return {
      data: {
        currentUser,
        subject: {
          ...target,
          labels: {
            nodes: item
              ? [
                  {
                    title: item.name,
                    id: 'gid://gitlab/Label/' + item.id,
                    lockOnMerge: state.locked,
                  },
                ]
              : [],
          },
        },
      },
    };
  }
  return {
    data: {
      currentUser,
      subject: target,
      grants: {
        fullPath: 'platform',
        userPermissions: { createLabel: true, adminLabel: true },
      },
    },
  };
}
export function respond(request) {
  const url = new URL(request.url());
  const path = url.pathname.split('/api/v4')[1] ?? '';
  const method = request.method();
  const body = request.postData() ? JSON.parse(request.postData()) : undefined;
  const reply = (data, status = 200) =>
    request.respond({
      status,
      contentType: 'application/json',
      body: data === undefined ? '' : JSON.stringify(data),
    });
  if (
    url.pathname.endsWith('/api/graphql') &&
    /query (LabelsAccess|LabelLock)/.test(body?.query)
  )
    return reply(identity(body.query, body.variables));
  const match = path.match(
    /^\/(groups\/8|projects\/77)\/labels(?:\/(\d+)(?:\/(subscribe|unsubscribe|promote))?)?$/,
  );
  if (!match) return resource(request);
  const group = match[1] === 'groups/8';
  const local = group ? state.group : state.project;
  if (method === 'GET') {
    if (group) return reply(local);
    const rows = local.map((item) => ({
      ...item,
      is_project_label: true,
      priority: item.priority ?? null,
    }));
    if (url.searchParams.get('include_ancestor_groups') === 'true')
      rows.push(
        ...state.group.map((item) => ({
          ...item,
          is_project_label: false,
          priority: null,
          subscribed: state.localSubscriptions.has(item.id),
        })),
      );
    return reply(rows);
  }
  state.writes.push([method, path, body]);
  const id = Number(match[2]);
  const index = local.findIndex((item) => item.id === id);
  const item = local[index];
  if (!match[2] && method === 'POST') {
    const created = label(
      group ? 92 : 91,
      body.name,
      body.color,
      body.description,
      body,
    );
    local.push(created);
    return reply(created, 201);
  }
  if (method === 'POST' && match[3]) {
    const value = match[3] === 'subscribe';
    if (item) item.subscribed = value;
    else if (value) state.localSubscriptions.add(id);
    else state.localSubscriptions.delete(id);
    return reply({});
  }
  if (!item) return reply({}, 404);
  if (method === 'PUT' && match[3] === 'promote') {
    state.group.push(...local.splice(index, 1));
    return reply({});
  }
  if (method === 'PUT') {
    const { new_name, ...fields } = body;
    Object.assign(item, fields);
    if (new_name) item.name = new_name;
    return reply(item);
  }
  if (method === 'DELETE') {
    local.splice(index, 1);
    return reply(undefined, 204);
  }
  return reply({}, 400);
}
