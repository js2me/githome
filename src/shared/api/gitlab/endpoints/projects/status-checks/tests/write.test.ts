import { afterEach, expect, it, vi } from 'vitest';
import { type CheckReport, ServiceInput } from '../contracts';
import { type Edit, propose } from '../normalize';
import { readServicesReport } from '../read';
import { saveStatusService } from '../write';
import { fixture, main, path, release, scope, signal } from './fixture';

afterEach(() => vi.unstubAllGlobals());

const initial: Edit = {
  id: 11,
  name: 'QA',
  hmac: true,
  replace: false,
  branches: [main],
};
const renamed = { ...initial, name: 'Checks' };
const create: Edit = {
  name: 'Security',
  hmac: true,
  replace: true,
  branches: [release, main],
};
const remove = { type: 'delete', id: 11, confirmation: 'QA' } as const;
const address = 'https://service.example/hidden';
async function save(
  report: CheckReport,
  edit: Edit,
  input = new ServiceInput('', ''),
) {
  return {
    type: 'save' as const,
    proposal: await propose(report, edit, input),
    input,
    confirmed: true,
    allowHttp: false,
  };
}
it('creates, edits, unscopes and removes checks with a private key once and sparse PUT bodies', async () => {
  const { writes } = fixture();
  const report = await readServicesReport(scope, signal);
  const input = new ServiceInput(address, 'secret');
  const created = await saveStatusService(
    scope,
    report,
    await save(report, create, input),
    signal,
  );
  expect(input.secret).toBe('');
  expect(input.address).toBe('');
  expect(created.services[1]).toMatchObject({
    id: 32,
    name: create.name,
    branches: [main, release],
    hmac: true,
  });
  const updated = await saveStatusService(
    scope,
    created,
    await save(created, renamed),
    signal,
  );
  const all = await saveStatusService(
    scope,
    updated,
    await save(updated, { ...renamed, branches: [] }),
    signal,
  );
  expect(all.services[0].branches).toEqual([]);
  const next = await saveStatusService(
    scope,
    all,
    await save(
      all,
      { ...renamed, replace: true, branches: [] },
      new ServiceInput('https://host.example:8082/other', ''),
    ),
    signal,
  );
  const deleted = await saveStatusService(
    scope,
    next,
    { ...remove, confirmation: renamed.name },
    signal,
  );
  expect(deleted.services).toEqual([created.services[1]]);
  expect(writes).toEqual([
    {
      method: 'POST',
      path,
      redirect: 'error',
      body: {
        name: create.name,
        external_url: address,
        shared_secret: 'secret',
        protected_branch_ids: [4, 5],
      },
    },
    {
      method: 'PUT',
      path: `${path}/11`,
      redirect: 'error',
      body: { name: renamed.name },
    },
    {
      method: 'PUT',
      path: `${path}/11`,
      redirect: 'error',
      body: { protected_branch_ids: [] },
    },
    {
      method: 'PUT',
      path: `${path}/11`,
      redirect: 'error',
      body: { external_url: 'https://host.example:8082/other' },
    },
    {
      method: 'DELETE',
      path: `${path}/11`,
      redirect: 'error',
      body: undefined,
    },
  ]);
});
it('requires a separate acknowledgement for HTTP and sends no key when disabled', async () => {
  const { writes } = fixture();
  const report = await readServicesReport(scope, signal);
  const url = 'http://private.example/receive';
  const change = () =>
    save(
      report,
      { ...create, hmac: false, branches: [] },
      new ServiceInput(url, ''),
    );
  await expect(
    saveStatusService(scope, report, await change(), signal),
  ).rejects.toThrow();
  await saveStatusService(
    scope,
    report,
    { ...(await change()), allowHttp: true },
    signal,
  );
  expect(writes).toEqual([
    {
      method: 'POST',
      path,
      redirect: 'error',
      body: { name: create.name, external_url: url },
    },
  ]);
});
it.each([
  { ...remove, confirmation: ' QA' },
  { ...remove, id: 22 },
])('requires the exact service name and ID', async (change) => {
  const { writes } = fixture();
  const report = await readServicesReport(scope, signal);
  await expect(
    saveStatusService(scope, report, change, signal),
  ).rejects.toThrow();
  expect(writes).toEqual([]);
});
it.each([
  { edit: initial },
  { edit: { ...renamed, name: ' ' } },
  { edit: { ...renamed, hmac: false } },
  { edit: { ...renamed, id: 22 } },
  { edit: { ...renamed, branches: [{ ...main, name: 'changed' }] } },
  { edit: { ...renamed, branches: [main, main] } },
  { edit: renamed, address },
  { edit: renamed, secret: 'secret' },
  { edit: { ...create, name: 'QA' }, secret: 'key', address },
  { edit: create, secret: '   ', address },
  { edit: create, address },
  { edit: { ...create, hmac: false }, address, secret: 'key' },
])(
  'refuses unsupported or ineffective changes %o',
  async ({ edit, address, secret }) => {
    fixture();
    const report = await readServicesReport(scope, signal);
    await expect(
      propose(report, edit, new ServiceInput(address ?? '', secret ?? '')),
    ).rejects.toThrow();
  },
);
it('compares the confirmed host, hidden path and explicit consent to the request', async () => {
  const { writes } = fixture();
  const report = await readServicesReport(scope, signal);
  const change = await save(
    report,
    create,
    new ServiceInput(address, 'secret'),
  );
  for (const input of [
    new ServiceInput(`${address}-other`, 'secret'),
    new ServiceInput('https://other.example/hidden', 'secret'),
  ]) {
    await expect(
      saveStatusService(scope, report, { ...change, input }, signal),
    ).rejects.toThrow();
    expect(input.secret).toBe('');
  }
  await expect(
    saveStatusService(scope, report, { ...change, confirmed: false }, signal),
  ).rejects.toThrow();
  expect(change.input.secret).toBe('');
  expect(writes).toEqual([]);
});
it('does not lose scoped branches when the protected refs fail to load', async () => {
  const { writes, state } = fixture();
  state.branchStatus = 403;
  const report = await readServicesReport(scope, signal);
  expect(report.branches).toBeUndefined();
  await expect(save(report, { ...renamed, branches: [] })).rejects.toThrow();
  await expect(
    saveStatusService(scope, report, remove, signal),
  ).rejects.toThrow();
  expect(writes).toEqual([]);
});
it.each([
  'path',
  'query',
  'actor',
  'role',
  'branch',
  'other',
  'token',
  'secret',
  'cancelled',
  'mutation',
])('blocks concurrent changes to %s before sending', async (kind) => {
  const { writes, state } = fixture();
  const target = { ...scope, connection: { ...scope.connection } };
  const report = await readServicesReport(target, signal);
  const change = await save(
    report,
    create,
    new ServiceInput(address, 'secret'),
  );
  let current = true;
  if (kind === 'path')
    state.services[0].external_url =
      'https://host.example:8082/other?key=hidden';
  if (kind === 'query')
    state.services[0].external_url =
      'https://host.example:8082/private?key=other';
  if (kind === 'actor') state.actor = 'gid://gitlab/User/44';
  if (kind === 'role') state.level = 30;
  if (kind === 'branch') state.branches[0].name = 'other';
  if (kind === 'other') state.services.push({ ...state.services[0], id: 44 });
  state.before = () => {
    if (kind === 'token') target.connection.gitToken = 'changed';
    if (kind === 'secret') change.input.clear();
    if (kind === 'cancelled') current = false;
    if (kind === 'mutation') change.proposal.name = 'updated';
  };
  await expect(
    saveStatusService(target, report, change, signal, () => current),
  ).rejects.toThrow();
  expect(writes).toEqual([]);
  expect(change.input.secret).toBe('');
});
it.each([
  [403, 'denied'],
  [404, 'changed'],
  [422, 'rejected'],
  [429, 'limited'],
  [500, 'uncertain'],
  [-1, 'uncertain'],
  [202, 'uncertain'],
] as const)(
  'surfaces %i without server details or automatic retries',
  async (status, key) => {
    const { writes, state } = fixture();
    state.writeStatus = status;
    const report = await readServicesReport(scope, signal);
    const change = await save(
      report,
      create,
      new ServiceInput(address, 'secret'),
    );
    await expect(
      saveStatusService(scope, report, change, signal),
    ).rejects.toMatchObject({ key: `statusServices.${key}` });
    expect(change.input.secret).toBe('');
    expect(writes).toHaveLength(1);
  },
);
it.each(['ignored', 'hmac', 'branch', 'another', 'read', 'url'])(
  'requires verified readback for %s',
  async (kind) => {
    const { writes, state } = fixture();
    state.ignore = kind === 'ignored';
    state.after = () => {
      if (kind === 'hmac') state.services[1].hmac = false;
      if (kind === 'branch') state.services[1].protected_branches = [];
      if (kind === 'another') state.services[0].name = 'other';
      if (kind === 'read') state.readStatus = 403;
      if (kind === 'url') state.services[1].external_url = `${address}/new`;
    };
    const report = await readServicesReport(scope, signal);
    await expect(
      saveStatusService(
        scope,
        report,
        await save(report, create, new ServiceInput(address, 'secret')),
        signal,
      ),
    ).rejects.toMatchObject({ key: 'statusServices.uncertain' });
    expect(writes).toHaveLength(1);
  },
);
