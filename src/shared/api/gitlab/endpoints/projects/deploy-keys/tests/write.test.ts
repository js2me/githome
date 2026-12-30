import { afterEach, expect, it, vi } from 'vitest';
import type { KeyChange } from '../contracts';
import { identifyPublicKey } from '../public';
import { readKeys, readSource } from '../read';
import { saveKey } from '../write';
import { fixture, signal, valid, wire } from './fixture';

afterEach(() => vi.unstubAllGlobals());

const remove = { kind: 'remove', id: 1 } as const;
const add = async (): Promise<Extract<KeyChange, { kind: 'add' }>> => ({
  kind: 'add',
  title: 'Builder',
  write: false,
  key: wire(3).key,
  expires: '2099-07-23T14:00:00.000Z',
  fingerprint: (await identifyPublicKey(wire(3).key)).fingerprint,
});

it('posts an exact public key without the comment, with a UTC expiration and explicit read-only access', async () => {
  const { project, writes } = fixture();
  const report = await readKeys(project, signal);
  const result = await saveKey(project, report, await add(), '', signal, valid);
  expect(writes).toEqual([
    {
      path: '/projects/77/deploy_keys',
      method: 'POST',
      date: null,
      body: {
        title: 'Builder',
        key: wire(3).key.split(' ').slice(0, 2).join(' '),
        can_push: false,
        expires_at: '2099-07-23T14:00:00.000Z',
      },
    },
  ]);
  expect(result.id).toBe(3);
  expect(result.report.keys).toHaveLength(2);
  expect(result.matched).toBe(true);
});
it('checks protected branch associations again before granting write access to a public key', async () => {
  const { project, state, writes } = fixture();
  const report = await readKeys(project, signal);
  state.grants.push('production');
  await expect(
    saveKey(
      project,
      report,
      { ...(await add()), write: true },
      project.fullPath,
      signal,
      valid,
    ),
  ).rejects.toMatchObject({ key: 'deployKeys.changed' });
  expect(writes).toHaveLength(0);
});
it('discloses GitLab reuse with changed expiry or silently ignored shared titles', async () => {
  const { project, writes, state } = fixture();
  state.keepExisting = true;
  const report = await readKeys(project, signal);
  const saved = await saveKey(project, report, await add(), '', signal, valid);
  expect(saved.matched).toBe(false);
  expect(saved.report.keys[1]).toMatchObject({
    title: 'Shared',
    expires: null,
  });
  state.readonlyTitle = true;
  const partial = await saveKey(
    project,
    saved.report,
    { kind: 'edit', id: 1, title: 'Renamed', write: true },
    project.fullPath,
    signal,
    valid,
  );
  expect(partial.matched).toBe(false);
  expect(partial.report.keys[0]).toMatchObject({ title: 'key 1', write: true });
  expect(writes).toHaveLength(2);
});
it('enables an existing key with read access after checking the source again', async () => {
  const { project, writes, state } = fixture();
  const report = await readKeys(project, signal);
  const { source, keys } = await readSource(
    project,
    '#88',
    report.actor,
    signal,
  );
  const change = { kind: 'enable', source, previous: keys[0] } as const;
  state.source.title = 'Different';
  await expect(
    saveKey(project, report, change, '', signal, valid),
  ).rejects.toMatchObject({ key: 'deployKeys.changed' });
  expect(writes).toHaveLength(0);
  state.source.title = 'key 9';
  const result = await saveKey(project, report, change, '', signal, valid);
  expect(result.matched).toBe(true);
  expect(result.report.keys[1].write).toBe(false);
  expect(writes).toEqual([
    {
      path: '/projects/77/deploy_keys/9/enable',
      method: 'POST',
      date: null,
      body: undefined,
    },
  ]);
});
it('uses sparse edits and a server timestamp for removing a specific association', async () => {
  const { project, writes, state } = fixture();
  const report = await readKeys(project, signal);
  state.original.last_used_at = '2026-04-01T00:00:00Z';
  const saved = await saveKey(
    project,
    report,
    { kind: 'edit', id: 1, title: 'key 1', write: true },
    project.fullPath,
    signal,
    valid,
  );
  expect(writes[0]).toMatchObject({ method: 'PUT', body: { can_push: true } });
  expect(Object.keys(writes[0].body as object)).toEqual(['can_push']);
  const after = await saveKey(
    project,
    saved.report,
    remove,
    project.fullPath,
    signal,
    valid,
  );
  expect(writes[1]).toMatchObject({
    method: 'DELETE',
    date: 'Sat, 12 Dec 2026 12:00:00 GMT',
    path: '/projects/77/deploy_keys/1',
  });
  expect(after.report.keys).toEqual([]);
});
it.each([
  'permission',
  'archived',
  'marked',
  'actor',
  'path',
  'id',
  'item',
  'grant',
  'read',
  'detail',
  'connection',
  'tab',
  'cancelled',
])('blocks stale %s on revoke', async (kind) => {
  const { state, project, writes } = fixture();
  const report = await readKeys(project, signal);
  const controller = new AbortController();
  switch (kind) {
    case 'permission':
      state.admin = false;
      break;
    case 'archived':
      state.archived = true;
      break;
    case 'marked':
      state.marked = true;
      break;
    case 'actor':
      state.actor++;
      break;
    case 'path':
      state.path = 'new/path';
      break;
    case 'id':
      state.id++;
      break;
    case 'item':
      state.original.can_push = true;
      break;
    case 'grant':
      state.grants.push('feature/*');
      break;
    case 'read':
      state.deniedProtection = true;
      break;
    case 'detail':
      state.detailChange = true;
      break;
    case 'connection':
      project.connection.id = 'b';
      break;
    case 'cancelled':
      controller.abort();
      break;
  }
  let count = 0;
  await expect(
    saveKey(
      project,
      report,
      remove,
      project.fullPath,
      controller.signal,
      () => kind !== 'tab' || ++count === 1,
    ),
  ).rejects.toBeTruthy();
  expect(writes).toEqual([]);
});
it('requires explicit write or removal confirmation and rejects malformed input locally', async () => {
  const { project, writes, fetch } = fixture();
  const report = await readKeys(project, signal);
  const create = await add();
  fetch.mockClear();
  for (const change of [
    remove,
    { ...create, write: true },
    { ...create, key: '-----BEGIN PRIVATE KEY-----' },
    { ...create, expires: '2000-01-01' },
    { ...create, title: '\n' },
    { ...create, title: '-----BEGIN OPENSSH PRIVATE KEY-----' },
    { ...create, title: wire(3).key },
    { ...create, fingerprint: 'different' },
    { ...create, key: wire(1).key, fingerprint: report.keys[0].fingerprint },
    { kind: 'edit', id: 1, title: 'key 1', write: true },
    { kind: 'edit', id: 1, title: 'key 1', write: false },
  ] satisfies KeyChange[])
    await expect(
      saveKey(project, report, change, 'wrong', signal, valid),
    ).rejects.toBeTruthy();
  expect(writes).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();
});
it.each([
  [400, 'rejected'],
  [403, 'denied'],
  [409, 'changed'],
  [412, 'changed'],
  [429, 'limited'],
  [502, 'uncertain'],
  [0, 'uncertain'],
] as const)('does not retry a write after %s', async (status, key) => {
  const { project, state, writes } = fixture();
  const report = await readKeys(project, signal);
  state.status = status;
  state.lost = !status;
  await expect(
    saveKey(project, report, remove, project.fullPath, signal, valid),
  ).rejects.toMatchObject({ key: `deployKeys.${key}` });
  expect(writes).toHaveLength(1);
});
it('requires matching readback after 201 and 204', async () => {
  const { project, state, writes } = fixture();
  const report = await readKeys(project, signal);
  state.missing = true;
  for (const change of [remove, await add()])
    await expect(
      saveKey(project, report, change, project.fullPath, signal, valid),
    ).rejects.toMatchObject({ key: 'deployKeys.uncertain' });
  expect(writes).toHaveLength(2);
});
