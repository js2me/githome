import { afterEach, expect, it, vi } from 'vitest';
import { ServiceInput } from '../contracts';
import { inputAddress, propose } from '../normalize';
import { readServicesReport } from '../read';
import { fixture, main, scope, signal } from './fixture';

afterEach(() => vi.unstubAllGlobals());

it('keeps endpoint hosts and branch names without retaining paths, credentials or secret fields', async () => {
  const { state, fetch } = fixture();
  state.services.push({
    ...state.services[0],
    id: 3,
    name: 'Test',
    external_url: 'http://user:pass@example.test/hook',
    shared_secret: 'secret',
  });
  const report = await readServicesReport(scope, signal);
  expect(report.access).toMatchObject({ level: 40, actor: state.actor });
  expect(report.branches?.map(({ id }) => id)).toEqual([4, 5]);
  expect(report.services).toMatchObject([
    {
      id: 3,
      endpoint: { origin: 'http://example.test', secure: false },
      editable: false,
    },
    {
      id: 11,
      endpoint: { origin: 'https://host.example:8082', secure: true },
      branches: [main],
      editable: true,
    },
  ]);
  expect(JSON.stringify(report)).not.toMatch(
    /pass@|hidden|secret|hook|private|fixture/,
  );
  expect(
    fetch.mock.calls.every(
      ([url]) => url.includes('git.example') || url.startsWith('/'),
    ),
  ).toBe(true);
});
it.each([
  { actor: 'user' },
  { archived: true },
  { pending: true },
  { edit: false },
  { level: 30 },
  { level: 41 },
  { available: false },
  { admin: true, edit: false },
  { id: 8 },
  { fullPath: 'other/project' },
])('rejects access before loading check URLs when %o', async (overrides) => {
  const { state, fetch } = fixture();
  Object.assign(state, overrides);
  await expect(readServicesReport(scope, signal)).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(1);
});
it.each([
  { id: 0 },
  { name: '' },
  { project_id: 8 },
  { external_url: 'file:///invalid' },
  { protected_branches: null },
  { protected_branches: [{ ...main, project_id: 6 }] },
  { protected_branches: [main, main] },
])('rejects incomplete or conflicting checks with %o', async (overrides) => {
  const { state } = fixture();
  Object.assign(state.services[0], overrides);
  await expect(readServicesReport(scope, signal)).rejects.toThrow();
});
it('does not deduplicate ambiguous service IDs', async () => {
  const { state } = fixture();
  state.services.push({ ...state.services[0] });
  await expect(readServicesReport(scope, signal)).rejects.toMatchObject({
    key: 'statusServices.changed',
  });
});
it('makes checks with unknown HMAC read-only', async () => {
  const { state } = fixture();
  delete state.services[0].hmac;
  expect((await readServicesReport(scope, signal)).services[0].editable).toBe(
    false,
  );
});
it.each([
  '',
  'https:///host.test',
  'http://host.test/a b',
  'http://user:pass@host.test',
  'http://host.test/endpoint?token=x',
  'https://host.test/#abc',
  'mailto:qa@example.com',
  'https://host.test\\other',
])('rejects invalid new destinations %s', (input) => {
  expect(inputAddress(input)).toBeUndefined();
});
it('never serializes user-provided addresses or secrets', async () => {
  fixture();
  const report = await readServicesReport(scope, signal);
  const input = new ServiceInput('https://api.example/private', 'secret');
  const review = await propose(
    report,
    { name: 'Audit', replace: true, hmac: true, branches: [] },
    input,
  );
  expect(JSON.stringify([review, input])).not.toMatch(/secret|private/);
  expect(review.endpoint.origin).toBe('https://api.example');
});
