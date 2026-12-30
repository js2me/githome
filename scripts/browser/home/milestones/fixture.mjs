import { respond as resource } from '../navigation/fixture.mjs';
export { host } from '../navigation/fixture.mjs';

const milestone = (id, title, values = {}, group = false) => ({
  id,
  iid: id + 100,
  title,
  description: '',
  start_date: null,
  due_date: null,
  updated_at: '2026-09-12T08:00:00Z',
  state: 'active',
  ...(group ? { group_id: 8 } : { project_id: 77 }),
  ...values,
});
export const state = {
  writes: [],
  reads: [],
  stats: 0,
  level: 15,
  project: [
    milestone(1, 'Version 2.1', {
      start_date: '2024-03-01',
      due_date: '2024-04-15',
      description: 'New keyboard shortcuts and accessibility fixes.',
      expired: true,
    }),
    milestone(2, 'Quarterly release', {
      start_date: '2090-01-01',
      due_date: '2090-01-30',
    }),
    milestone(3, 'Version 2.0', { state: 'closed' }),
    milestone(4, 'Bug fixes'),
  ],
  group: [
    milestone(
      7,
      'Platform updates',
      { description: 'Team-wide maintenance' },
      true,
    ),
    milestone(
      8,
      'Internationalization: ' + '本地化'.repeat(18),
      { description: '<img src=x onerror=alert(1)>' },
      true,
    ),
  ],
};
const user = { id: 'gid://gitlab/User/42' };
function subject(group) {
  return {
    id: group ? 'gid://gitlab/Group/8' : 'gid://gitlab/Project/77',
    fullPath: group ? 'platform' : 'platform/portal',
    archived: false,
    markedForDeletion: false,
    maxAccessLevel: { integerValue: state.level },
    userPermissions: { read: true, adminAllResources: false },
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
  if (url.pathname.endsWith('/api/graphql')) {
    if (body.query.includes('MilestonesAccess'))
      return reply({
        data: {
          currentUser: user,
          subject: subject(body.variables.path === 'platform'),
        },
      });
    if (body.query.includes('MilestoneProgress')) {
      state.stats++;
      const id = body.variables.id;
      const item = [...state.group, ...state.project].find(
        (row) => row.id === Number(id.split('/').at(-1)),
      );
      return reply({
        data: {
          currentUser: user,
          milestone: item && {
            id,
            title: item.title,
            ...(item.group_id
              ? { group: { id: 'gid://gitlab/Group/8' } }
              : { project: { id: 'gid://gitlab/Project/77' } }),
            stats: { closedIssuesCount: 3, totalIssuesCount: 7 },
          },
        },
      });
    }
  }
  const match = path.match(
    /^\/(groups\/8|projects\/77)\/milestones(?:\/(\d+)(\/promote)?)?$/,
  );
  if (!match) return resource(request);
  const group = match[1] === 'groups/8';
  const local = group ? state.group : state.project;
  if (method === 'GET') {
    state.reads.push(url.href);
    const title = url.searchParams.get('title');
    const page = Number(url.searchParams.get('page'));
    let rows = [...local];
    if (!group && url.searchParams.get('include_ancestors') === 'true')
      rows.push(...state.group);
    if (group && url.searchParams.get('include_descendants') === 'true')
      rows.push(...state.project);
    if (title) rows = rows.filter((row) => row.title === title);
    return reply(rows.slice((page - 1) * 3, page * 3), 200, {
      'X-Page': String(page),
      'X-Total-Pages': String(Math.ceil(rows.length / 3)),
    });
  }
  state.writes.push([method, path, body]);
  if (method === 'POST' && !match[2]) {
    const result = milestone(group ? 92 : 91, body.title, body, group);
    local.push(result);
    return reply(result, 201);
  }
  const index = local.findIndex((item) => item.id === Number(match[2]));
  const item = local[index];
  if (!item) return reply({}, 404);
  if (method === 'POST' && match[3]) {
    local.splice(index, 1);
    const { project_id, ...rest } = item;
    const result = { ...rest, id: 99, group_id: 8 };
    state.group.push(result);
    return reply(result, 201);
  }
  if (method === 'PUT') {
    const { state_event, ...fields } = body;
    Object.assign(item, fields);
    if (state_event) item.state = state_event === 'close' ? 'closed' : 'active';
    return reply(item);
  }
  if (method === 'DELETE') {
    local.splice(index, 1);
    return reply(undefined, 204);
  }
  return reply({}, 400);
}
