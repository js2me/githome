import { expect, vi } from 'vitest';
import { confirmation, type WebhookScope } from '../contracts';
import { initialFields, planHook } from '../edit/plan';
import { WebhookSecrets } from '../edit/secrets';
import { hookEvents } from '../events';
import { listHooks, readHook } from '../read';
import { type HookChange, saveHook } from '../write';

export const secret = 'secret-that-must-stay-hidden';
export const timestamp = '2026-12-26T09:00:00Z';
export const delivery = {
  id: 209,
  created_at: timestamp,
  trigger: 'merge_request_hooks',
  response_status: '504',
  url: `https://example.test/${secret}`,
  request_headers: { Authorization: secret },
  request_data: { note: secret },
  response_headers: { Cookie: secret },
  response_body: secret,
};
export const makeScope = (group = false): WebhookScope => ({
  connection: {
    id: 'personal',
    gitlabUrl: 'https://gitlab.test/root',
    gitToken: 'gitlab-private-token',
    provider: 'gitlab',
  },
  kind: group ? 'groups' : 'projects',
  id: 35,
  fullPath: group ? 'team' : 'team/portal',
});
export function record(group = false) {
  return {
    id: 19,
    [group ? 'group_id' : 'project_id']: 35,
    created_at: timestamp,
    url: `https://automation.test/${secret}?key=${secret}`,
    name: 'Notifications',
    description: 'Route releases',
    ...Object.fromEntries(
      hookEvents(group ? 'groups' : 'projects').map((key) => [key, false]),
    ),
    merge_requests_events: true,
    push_events: false,
    enable_ssl_verification: true,
    token_present: true,
    signing_token_present: false,
    log_successful_deliveries: false,
    log_failed_deliveries: true,
    alert_status: 'executable',
    push_events_branch_filter: null,
    branch_filter_strategy: 'all_branches',
    custom_headers: [{ key: 'X-Mail', value: secret }],
    url_variables: [{ key: 'path', value: secret }],
    custom_webhook_template: `{"key":"${secret}"}`,
  };
}
export function mock(group = false) {
  const scope = makeScope(group);
  const path = `/api/v4/${scope.kind}/35/hooks`;
  const controller = new AbortController();
  const { signal } = controller;
  const writes: {
    path: string;
    method: string;
    body: Record<string, unknown> | undefined;
    conditional: string | null;
  }[] = [];
  const data = {
    currentUser: { id: 'gid://gitlab/User/18' },
    subject: {
      id: `gid://gitlab/${group ? 'Group' : 'Project'}/35`,
      fullPath: scope.fullPath,
      archived: false,
      markedForDeletion: false,
      maxAccessLevel: { integerValue: group ? 50 : 40 },
      userPermissions: { edit: true, administrator: false },
    },
  };
  const server = {
    records: [record(group)],
    deliveries: [{ ...delivery }],
    listStatus: 200,
    writeStatus: 0,
    current: true,
    ignore: false,
    beforeDetail: () => {},
    beforeList: () => {},
  };
  const http = vi.fn(async (input: string, init: RequestInit) => {
    const url = new URL(input, 'https://app.test');
    const route = url.pathname.split('/root')[1];
    const method = init.method ?? 'GET';
    const headers = new Headers(init.headers);
    expect(headers.get('PRIVATE-TOKEN')).toBe(scope.connection.gitToken);
    expect(input).not.toContain(secret);
    expect(init.signal).toBe(signal);
    if (route === '/api/graphql') return Response.json({ data });
    expect(init.cache).toBe('no-store');
    expect(init.redirect).toBe('error');
    const json = (value: unknown, status = 200) =>
      Response.json(value, {
        status,
        headers: { 'X-Next-Page': '', Date: 'Wed, 30 Dec 2026 12:00:00 GMT' },
      });
    const id = Number(route.slice(path.length + 1).split('/')[0]);
    const hook = server.records.find((item) => item.id === id);
    if (method === 'GET') return read();
    function read() {
      if (route === path) {
        server.beforeList();
        return json(
          server.records.map((item) =>
            group
              ? item
              : {
                  ...item,
                  custom_headers: undefined,
                  url_variables: undefined,
                },
          ),
          server.listStatus,
        );
      }
      if (!hook) return json({ error: secret }, 404);
      if (route === `${path}/${id}/events`) return json(server.deliveries);
      server.beforeDetail();
      return json(hook);
    }
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    writes.push({
      path: route,
      method,
      body,
      conditional: headers.get('if-unmodified-since'),
    });
    if (server.writeStatus) return json({ error: secret }, server.writeStatus);
    if (method === 'DELETE' && hook) return remove(hook);
    function remove(hook: ReturnType<typeof record>) {
      if (!server.ignore) {
        if (route.includes('/custom_headers/')) hook.custom_headers = [];
        else if (route.includes('/url_variables/')) hook.url_variables = [];
        else server.records = server.records.filter((item) => item !== hook);
      }
      return new Response(null, { status: 204 });
    }
    if (route.endsWith('/resend')) return json({ response_status: 204 }, 201);
    if (route.includes('/test/')) return json({ message: '201 Created' }, 201);
    return upsert();
    function upsert() {
      const created = {
        ...record(group),
        id: 45,
        token_present: false,
        merge_requests_events: false,
        name: '',
        description: '',
        custom_headers: [],
        url_variables: [],
        custom_webhook_template: '',
      };
      const target = hook ?? created;
      if (!server.ignore) {
        if (!hook) server.records.push(created);
        if (hook && body.url) {
          target.url_variables = [];
          target.custom_headers = [];
        }
        if (body.token) target.token_present = true;
        if (body.signing_token) target.signing_token_present = true;
        Object.assign(target, body);
      }
      return json(target, hook ? 200 : 201);
    }
  });
  vi.stubGlobal('fetch', http);
  const access = async () => {
    const report = await listHooks(scope, signal);
    const { hook } = await readHook(scope, 19, signal);
    const fields = initialFields(hook);
    const input = new WebhookSecrets();
    const confirmed = {
      confirmed: true,
      confirmation: confirmation(scope, hook),
    };
    const save = (change: HookChange) =>
      saveHook(scope, report, change, signal, () => server.current);
    async function plan() {
      const { review } = await planHook(scope, report, hook, fields, input);
      return {
        kind: 'save' as const,
        hook,
        fields,
        input,
        review,
        ...confirmed,
      };
    }
    return { report, hook, input, fields, confirmed, save, plan };
  };
  return {
    scope,
    path,
    http,
    writes,
    server,
    controller,
    signal,
    data,
    access,
  };
}
