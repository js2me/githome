import { afterEach, expect, it, vi } from 'vitest';
import { initialFields, planHook } from '../edit/plan';
import { WebhookSecrets } from '../edit/secrets';
import { parseDelivery } from '../parse';
import { readDeliveries } from '../read';
import { delivery, mock, secret } from './fixture';

afterEach(() => vi.unstubAllGlobals());

it.each([true, false])(
  'only updates chosen fields and verifies saved settings for group=%s',
  async (group) => {
    const { access, writes, path } = mock(group);
    const { save, plan, fields } = await access();
    fields.events.push_events = true;
    fields.strategy = 'regex';
    fields.pattern = '^releases/';
    fields.logs.log_successful_deliveries = true;
    const result = await save(await plan());
    expect(writes).toEqual([
      {
        path: `${path}/19`,
        method: 'PUT',
        body: {
          push_events: true,
          branch_filter_strategy: 'regex',
          push_events_branch_filter: '^releases/',
          log_successful_deliveries: true,
        },
        conditional: null,
      },
    ]);
    expect(result.report.hooks[0].events.push_events).toBe(true);
    expect(JSON.stringify([result, writes])).not.toContain(secret);
  },
);
it.each([true, false])(
  'creates group=%s webhook without implicit push events and protects hidden inputs',
  async (group) => {
    const { access, writes, path, scope } = mock(group);
    const { save, report } = await access();
    const fields = initialFields();
    fields.events = {
      push_events: false,
      [group ? 'member_events' : 'resource_deploy_token_events']: true,
    };
    fields.name = 'Delivery';
    const input = new WebhookSecrets();
    input.url = 'https://audit.test/hooks/{key}';
    input.token = secret;
    input.signingToken = `whsec_${btoa('x'.repeat(32))}`;
    input.variables = [{ key: 'key', value: secret }];
    input.headers = [{ key: 'X-Custom', value: secret }];
    const { review } = await planHook(scope, report, undefined, fields, input);
    const change = {
      kind: 'save' as const,
      fields,
      review,
      input,
      confirmed: true,
      confirmation: '',
    };
    expect(JSON.stringify(change)).not.toContain(secret);
    const result = await save(change);
    expect(result.report.hooks).toHaveLength(2);
    expect(JSON.stringify(result)).not.toContain(secret);
    expect(writes).toEqual([
      {
        method: 'POST',
        path,
        conditional: null,
        body: {
          name: 'Delivery',
          url: input.url,
          enable_ssl_verification: true,
          push_events: false,
          [group ? 'member_events' : 'resource_deploy_token_events']: true,
          token: secret,
          signing_token: input.signingToken,
          custom_headers: input.headers,
          url_variables: input.variables,
        },
      },
    ]);
    input.clear();
    expect(input.token).toBe('');
    expect(input.headers).toEqual([]);
  },
);
it.each([true, false])(
  'deletes only a freshly verified hook for group=%s',
  async (group) => {
    const { access, writes, path } = mock(group);
    const { save, confirmed, hook } = await access();
    const result = await save({ kind: 'delete', hook, ...confirmed });
    expect(result.report.hooks).toEqual([]);
    expect(writes).toEqual([
      {
        method: 'DELETE',
        path: `${path}/19`,
        conditional: 'Wed, 30 Dec 2026 12:00:00 GMT',
        body: undefined,
      },
    ]);
  },
);
it.each(['custom_headers', 'url_variables'] as const)(
  'supports deleting a single %s key',
  async (collection) => {
    const { access, path, writes } = mock();
    const { save, confirmed, hook } = await access();
    const key = collection === 'custom_headers' ? 'X-Mail' : 'path';
    await save({ kind: 'removeKey', hook, collection, key, ...confirmed });
    expect(writes[0].path).toBe(`${path}/19/${collection}/${key}`);
  },
);
it.each(['test', 'resend'] as const)(
  'requires a real delivery target and explicit confirmation for %s',
  async (kind) => {
    const { access, writes, path } = mock();
    const { save, hook, confirmed } = await access();
    const change =
      kind === 'test'
        ? { kind, event: 'merge_requests_events' as const, hook, ...confirmed }
        : {
            kind,
            delivery: parseDelivery(delivery),
            page: 1,
            filter: '' as const,
            hook,
            ...confirmed,
          };
    await expect(save({ ...change, confirmed: false })).rejects.toMatchObject({
      reason: 'changed',
    });
    const outcome = await save(change);
    expect(writes).toEqual([
      {
        method: 'POST',
        path: `${path}/19/${kind === 'test' ? 'test/merge_requests_events' : 'events/209/resend'}`,
        body: undefined,
        conditional: null,
      },
    ]);
    expect(outcome.responseStatus).toBe(kind === 'test' ? undefined : 204);
  },
);
it.each([
  'id',
  'private url',
  'template',
  'actor',
  'role',
  'role still eligible',
  'permission changed',
  'path',
  'archived',
  'marked',
  'token',
  'typed',
  'aborted',
  'stale',
])('blocks stale or unsafe %s mutation', async (kind) => {
  const { access, writes, server, data, controller } = mock();
  const { save, fields, plan } = await access();
  fields.name = 'Renamed';
  const change = await plan();
  if (kind === 'id') change.hook.id = 20;
  if (kind === 'private url') server.records[0].url += '-other';
  if (kind === 'template') server.records[0].custom_webhook_template = '{}';
  if (kind === 'actor') data.currentUser.id = 'gid://gitlab/User/93';
  if (kind === 'role still eligible')
    data.subject.maxAccessLevel.integerValue = 50;
  if (kind === 'permission changed') data.subject.userPermissions.edit = false;
  if (kind === 'role') {
    data.subject.maxAccessLevel.integerValue = 20;
    data.subject.userPermissions.edit = false;
  }
  if (kind === 'path') data.subject.fullPath = 'other';
  if (kind === 'archived') data.subject.archived = true;
  if (kind === 'marked') data.subject.markedForDeletion = true;
  if (kind === 'token') change.input.token = 'different';
  if (kind === 'typed') change.confirmed = false;
  if (kind === 'aborted') controller.abort();
  if (kind === 'stale')
    server.beforeDetail = () => {
      server.current = false;
    };
  await expect(save(change)).rejects.toBeTruthy();
  expect(writes).toHaveLength(0);
});
it.each(['disabled', 'invalid key', 'wrong name', 'gone', 'test group'])(
  'skips unauthorized dispatch %s',
  async (kind) => {
    const { access, writes, server } = mock(true);
    const { save, hook, confirmed } = await access();
    const send = () => {
      switch (kind) {
        case 'invalid key':
          return save({
            kind: 'removeKey',
            hook,
            collection: 'url_variables',
            key: '../header',
            ...confirmed,
          });
        case 'wrong name':
          return save({
            kind: 'delete',
            hook,
            ...confirmed,
            confirmation: 'other#19',
          });
        case 'gone':
          server.deliveries = [];
          return save({
            kind: 'resend',
            hook,
            delivery: parseDelivery(delivery),
            page: 1,
            filter: '',
            ...confirmed,
          });
        default:
          return save({
            kind: 'test',
            hook,
            event:
              kind === 'disabled'
                ? 'push_events'
                : 'resource_deploy_token_events',
            ...confirmed,
          });
      }
    };
    await expect(send()).rejects.toBeTruthy();
    expect(writes).toHaveLength(0);
  },
);
it.each([
  [403, 'denied'],
  [404, 'changed'],
  [412, 'changed'],
  [422, 'rejected'],
  [429, 'limited'],
  [502, 'uncertain'],
  [0, 'uncertain'],
] as const)(
  'never retries or exposes details for failure %s',
  async (status, reason) => {
    const { access, server, writes } = mock();
    const { save, hook, confirmed } = await access();
    server.writeStatus = status;
    server.ignore = true;
    const failure = save({ kind: 'delete', hook, ...confirmed });
    await expect(failure).rejects.toMatchObject({ reason });
    await expect(failure).rejects.not.toThrow(secret);
    expect(writes).toHaveLength(1);
  },
);
it.each(['successful', 'client_failure', 'server_failure', 504] as const)(
  'keeps delivery history %s free of request or response data',
  async (filter) => {
    const { scope, signal, http } = mock();
    const data = await readDeliveries(scope, 19, 2, filter, signal);
    expect(http.mock.calls[0][0]).toContain(
      `/hooks/19/events?page=2&per_page=20&status=${filter}`,
    );
    expect(data.items).toEqual([
      {
        id: 209,
        event: 'merge_requests_events',
        createdAt: '2026-12-26T09:00:00.000Z',
        status: 504,
      },
    ]);
    expect(JSON.stringify(data)).not.toContain(secret);
  },
);
