export const host = 'bulk.gitlab.test';
const users = ['Alice Chan', 'Tim Baker', 'Mia Wu'].map((name, index) => ({
  id: 21 + index,
  name,
  username: name.split(' ')[0].toLowerCase(),
  state: 'active',
}));
const projectUrl = 'https://' + host + '/team/session';
const catalog = [
  { id: 11, name: 'backend', color: '#1965ab' },
  { id: 12, name: 'urgent', color: '#b53129' },
];
const milestones = [{ id: 44, title: 'v2.0' }];
const requests = [
  'Restore saved searches',
  'Improve the session history',
  'Support invitations by email',
  'Update migration guide',
  'Resolve group access',
  'Retain search results',
  'Document user settings',
].map((title, index) => ({
  id: 101 + index,
  iid: index + 1,
  project_id: 77,
  title,
  web_url: projectUrl + '/-/merge_requests/' + (index + 1),
  author: users[1],
  state: index === 6 ? 'merged' : index === 5 ? 'closed' : 'opened',
  source_branch: 'topic/' + (index + 1),
  target_branch: 'main',
  updated_at: '2026-11-30T10:00:00Z',
  sha: 'a'.repeat(40),
  labels: ['backend'],
  assignees: [users[0]],
  reviewers: [],
  milestone: null,
  subscribed: false,
}));
export function createFixture() {
  const project = {
    id: 77,
    name: 'Session',
    path: 'session',
    path_with_namespace: 'team/session',
    namespace: { kind: 'group', name: 'Team', path: 'team' },
    default_branch: 'main',
    permissions: { project_access: { access_level: 40 } },
    web_url: projectUrl,
  };
  const data = {
    project,
    requests: structuredClone(requests),
    labels: structuredClone(catalog),
    writes: [],
    permissions: [],
    denied: new Set(),
    subscriptionFails: new Set(),
    gate: null,
    blocked: Promise.withResolvers(),
  };
  data.handle = async (request) => {
    const url = new URL(request.url());
    const path = url.pathname.replace('/git-proxy/' + host, '');
    const json = (value, status = 200) =>
      request.respond({ status, contentType: 'application/json', body: JSON.stringify(value) });
    const body = JSON.parse(request.postData() || '{}');
    const method = request.method();
    const root = '/api/v4/projects/77';
    if (path === '/api/graphql' && method === 'POST' && !body.query?.includes('mutation')) {
      if (!body.query?.includes('MrMetadata')) return json({ data: {} });
      const iid = Number(body.variables.iid);
      data.permissions.push(iid);
      return json({
        data: {
          project: {
            userPermissions: { adminAllResources: false },
            mergeRequest: {
              userPermissions: { adminMergeRequest: true, updateMergeRequest: !data.denied.has(iid) },
              labels: { nodes: [] },
            },
          },
        },
      });
    }
    const match = path.match(
      /^\/api\/v4\/projects\/77\/merge_requests\/(\d+)(?:\/(subscribe|unsubscribe))?$/,
    );
    const mr = match && data.requests[Number(match[1]) - 1];
    if (method === 'GET') {
      if (path === '/api/v4/user') return json(users[0]);
      if (path === root) return json(project);
      if (path === root + '/labels') return json(data.labels);
      if (path.startsWith(root + '/labels/')) {
        const label = data.labels.find((item) => String(item.id) === path.split('/').at(-1));
        return label ? json(label) : json({ message: 'Not found' }, 404);
      }
      if (path === root + '/members/all' || path === '/api/v4/users') return json(users);
      if (path === root + '/milestones') return json(milestones);
      if (path === root + '/merge_requests') {
        const state = url.searchParams.get('state');
        const term = url.searchParams.get('search') || '';
        const list = data.requests.filter(
          (row) => (!state || state === 'all' || row.state === state) && row.title.includes(term),
        );
        return json(list.slice(0, Number(url.searchParams.get('per_page')) || 20));
      }
      if (mr) return json(mr);
      return json([]);
    }
    data.writes.push([method, path, body]);
    if (method === 'PUT' && mr && !match[2]) {
      if (data.gate) {
        data.blocked.resolve();
        await data.gate.promise;
      }
      if (body.state_event) mr.state = body.state_event === 'close' ? 'closed' : 'opened';
      if (body.assignee_ids) mr.assignees = users.filter((user) => body.assignee_ids.includes(user.id));
      if (body.reviewer_ids) mr.reviewers = users.filter((user) => body.reviewer_ids.includes(user.id));
      if ('milestone_id' in body)
        mr.milestone = milestones.find((item) => item.id === body.milestone_id) ?? null;
      if (body.add_labels) mr.labels.push(...body.add_labels.split(','));
      if (body.remove_labels)
        mr.labels = mr.labels.filter((name) => !body.remove_labels.split(',').includes(name));
      mr.updated_at = '2026-12-01T14:05:00Z';
      return json(mr);
    }
    if (method === 'POST' && mr && match[2]) {
      if (data.subscriptionFails.has(mr.iid)) return json({ message: 'Forbidden' }, 403);
      mr.subscribed = match[2] === 'subscribe';
      return json(mr);
    }
    return json({ message: 'Unexpected mutation' }, 400);
  };
  return data;
}
