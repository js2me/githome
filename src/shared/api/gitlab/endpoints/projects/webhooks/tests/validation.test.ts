import { afterEach, expect, it, vi } from 'vitest';
import { initialFields, planHook, verifyHook } from '../edit/plan';
import { WebhookSecrets } from '../edit/secrets';
import { parseDelivery } from '../parse';
import { delivery, mock, record, secret } from './fixture';

afterEach(() => vi.unstubAllGlobals());

it.each([
  ['javascript:alert(1)', 'badUrl'],
  ['https://user:password@example.test', 'badUrl'],
  ['https://example.test/#token', 'badUrl'],
  ['https://example.test/{missing}', 'badKeys'],
  ['http://example.test/hook', 'unsafeTarget'],
  [record().url, 'duplicate'],
])('refuses new target %s', async (url, reason) => {
  const { scope, access, writes } = mock();
  const { report } = await access();
  const input = new WebhookSecrets();
  input.url = url;
  input.token = secret;
  await expect(
    planHook(scope, report, undefined, initialFields(), input),
  ).rejects.toMatchObject({ reason });
  expect(writes).toHaveLength(0);
});

it.each([
  ['signing key', 'badSecret'],
  ['newline', 'badSecret'],
  ['invalid header', 'badKeys'],
  ['duplicate header', 'badKeys'],
  ['invalid value', 'badKeys'],
  ['variable overwrite', 'badKeys'],
  ['wildcard', 'badPattern'],
  ['group event', 'invalid'],
  ['no events', 'missingEvents'],
  ['unmodified', 'noChanges'],
  ['url change without token', 'badSecret'],
  ['long template', 'badTemplate'],
])('rejects %s before presenting a confirmation', async (scenario, reason) => {
  const { access, writes } = mock();
  const { plan, input, fields } = await access();
  if (scenario === 'signing key') input.signingToken = 'whsec_invalid';
  if (scenario === 'newline') input.token = 'a\r\nb';
  if (scenario === 'invalid header')
    input.headers = [{ key: '../x', value: secret }];
  if (scenario === 'duplicate header')
    input.headers = [{ key: 'x-mail', value: secret }];
  if (scenario === 'invalid value')
    input.headers = [{ key: 'x-test', value: 'a%0Ab' }];
  if (scenario === 'variable overwrite')
    input.variables = [{ key: 'path', value: secret }];
  if (scenario === 'wildcard') {
    fields.events.push_events = true;
    fields.strategy = 'wildcard';
  }
  if (scenario === 'group event') fields.events.member_events = true;
  if (scenario === 'no events') fields.events.merge_requests_events = false;
  if (scenario === 'url change without token') {
    fields.replace = true;
    input.url = 'https://another.example.test';
  }
  if (scenario === 'long template') input.template = '界'.repeat(1400);
  await expect(plan()).rejects.toMatchObject({ reason });
  expect(writes).toHaveLength(0);
});

it('rejects extra subscriptions enabled by the server on create', async () => {
  const { hook } = await mock().access();
  const saved = { ...hook, template: undefined, variables: [], headers: [] };
  const patch = {
    url: record().url,
    push_events: false,
    merge_requests_events: true,
  };
  await expect(verifyHook(saved, patch)).resolves.toBeUndefined();
  saved.events.issues_events = true;
  await expect(verifyHook(saved, patch)).rejects.toMatchObject({
    reason: 'changed',
  });
});

it('treats an ignored edit as uncertain without retrying it', async () => {
  const { server, access, writes } = mock();
  const { save, plan, fields } = await access();
  fields.name = 'New title';
  server.ignore = true;
  await expect(save(await plan())).rejects.toMatchObject({
    reason: 'uncertain',
  });
  expect(writes).toHaveLength(1);
});

it('keeps malformed event and HTTP status out of history', () => {
  const item = parseDelivery({
    ...delivery,
    trigger: secret,
    response_status: `504 ${secret}`,
  });
  expect(item.status).toBeUndefined();
  expect(item.event).toBeUndefined();
  expect(JSON.stringify(item)).not.toContain(secret);
});
