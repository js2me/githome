import { respond } from '../access/push-rules-fixture.mjs';

export const secret = 'fixture-value-must-not-be-shown';
const project = '/projects/77/hooks';
const group = '/groups/8/hooks';
const created_at = '2026-12-29T15:30:00Z';
const record = {
  id: 19,
  name: 'Release notifications',
  description: 'Notify the deployment team',
  created_at,
  url: 'https://delivery.example.test/' + secret + '?credential=' + secret,
  alert_status: 'executable',
  disabled_until: null,
  push_events: true,
  push_events_branch_filter: 'release/*',
  branch_filter_strategy: 'wildcard',
  tag_push_events: false,
  merge_requests_events: true,
  issues_events: false,
  note_events: false,
  confidential_issues_events: false,
  confidential_note_events: false,
  pipeline_events: false,
  wiki_page_events: false,
  deployment_events: false,
  job_events: false,
  emoji_events: false,
  milestone_events: false,
  feature_flag_events: false,
  releases_events: true,
  resource_access_token_events: false,
  vulnerability_events: false,
  duo_flow_callback_enabled: false,
  token_present: true,
  signing_token_present: false,
  enable_ssl_verification: true,
  custom_headers: [{ key: 'X-Notify', value: secret }],
  url_variables: [{ key: 'auth', value: secret }],
  custom_webhook_template: secret,
  log_successful_deliveries: false,
  log_failed_deliveries: true,
};
const projectHooks = [
  { ...record, project_id: 77, resource_deploy_token_events: false },
  {
    ...record,
    id: 23,
    name: 'Merge checks',
    project_id: 77,
    description: '',
    push_events: false,
    releases_events: false,
    url: 'https://reviews.example.test/' + secret,
    alert_status: 'temporarily_disabled',
    disabled_until: '2026-12-31T06:00:00Z',
  },
];
const groupHooks = [
  {
    ...record,
    group_id: 8,
    project_events: false,
    subgroup_events: false,
    member_events: true,
    name: 'Group activity',
    url: 'https://team.example.test/' + secret,
  },
];
const event = {
  id: 256,
  trigger: 'merge_request_hooks',
  created_at,
  response_status: '504',
  url: 'https://mail.example.test/' + secret,
  request_data: { user: secret },
  response_body: secret,
  request_headers: { Authorization: secret },
  response_headers: { cookie: secret },
};
export const state = {
  writes: [],
  reads: [],
  history: [],
  pending: null,
  allowed: true,
  stale: false,
  unconfirmed: false,
};
export async function handle(request) {
  const url = new URL(request.url());
  const path = url.pathname.split('/api/v4')[1] || '';
  const method = request.method();
  const body = JSON.parse(request.postData() || '{}');
  const json = (value, status = 200, next = '') =>
    request.respond({
      status,
      body: status === 204 ? '' : JSON.stringify(value),
      contentType: 'application/json',
      headers: { 'X-Next-Page': next, Date: 'Wed, 30 Dec 2026 12:00:00 GMT' },
    });
  if (url.pathname.endsWith('/api/graphql')) {
    return respond({
      ...request,
      respond(response) {
        const result = JSON.parse(response.body);
        const { subject } = result.data;
        subject.userPermissions.edit = state.allowed;
        subject.maxAccessLevel = {
          integerValue: !state.allowed ? 20 : subject.id.includes('/Group/') ? 50 : 40,
        };
        return json(result);
      },
    });
  }
  const root = path.startsWith(project) ? project : path.startsWith(group) ? group : undefined;
  if (!root) return respond(request);
  const hooks = root === project ? projectHooks : groupHooks;
  const id = Number(path.slice(root.length + 1).split('/')[0]);
  const hook = hooks.find((item) => item.id === id);
  if (method === 'GET') {
    state.reads.push(path);
    if (path === root)
      return json(
        hooks.map((item) =>
          root === group ? item : { ...item, custom_headers: undefined, url_variables: undefined },
        ),
      );
    if (!hook) return json({ error: secret }, 404);
    if (path.endsWith('/events')) {
      const query = Object.fromEntries(url.searchParams);
      state.history.push(query);
      if (query.page === '2' || query.status === 'successful')
        return json([{ ...event, id: 257, response_status: '204', trigger: 'push_hooks' }]);
      return json([event], 200, query.status ? '' : '2');
    }
    if (state.stale) return json({ ...hook, url: hook.url + '-changed' });
    return json(hook);
  }
  state.writes.push([method, path, body, request.headers()['if-unmodified-since']]);
  if (state.pending) await state.pending.promise;
  if (state.unconfirmed) return json({ message: secret }, 502);
  if (method === 'DELETE' && hook) {
    if (path.endsWith('custom_headers/X-Notify')) hook.custom_headers = [];
    else hooks.splice(hooks.indexOf(hook), 1);
    return json(null, 204);
  }
  if (path.endsWith('/resend')) return json({ response_status: 202 }, 201);
  if (path.includes('/test/')) return json({ message: '201 Created' }, 201);
  if (method === 'PUT' && hook) {
    Object.assign(hook, body);
    return json(hook);
  }
  if (method === 'POST' && path === root) {
    const created = {
      ...hooks[0],
      ...Object.fromEntries(
        Object.keys(hooks[0])
          .filter((key) => key.endsWith('_events'))
          .map((key) => [key, false]),
      ),
      duo_flow_callback_enabled: false,
      log_successful_deliveries: false,
      id: 93,
      name: '',
      description: '',
      created_at,
      push_events_branch_filter: null,
      branch_filter_strategy: 'all_branches',
      token_present: !!body.token,
      custom_headers: [],
      url_variables: [],
      custom_webhook_template: '',
      ...body,
    };
    hooks.push(created);
    return json(created, 201);
  }
  return json({ error: secret }, 400);
}
