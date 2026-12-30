import { afterEach, expect, it, vi } from 'vitest';
import { identifyPublicKey, parseKey, publicLine } from '../public';
import { readKeys, readSource } from '../read';
import { fixture, signal, wire } from './fixture';

afterEach(() => vi.unstubAllGlobals());
it('shows the OpenSSH fingerprint and omits key material and comments from reports', async () => {
  const { state, project, fetch } = fixture();
  state.keys.push({ ...wire(2), can_push: true });
  const report = await readKeys(project, signal);
  expect(report.branches).toEqual({ 1: ['main'] });
  expect(report.keys).toHaveLength(2);
  expect(report.keys[0].fingerprint).toBe(
    `SHA256:${state.original.fingerprint_sha256}`,
  );
  expect(report.keys[1].write).toBe(true);
  expect(JSON.stringify(report)).not.toContain('node-');
  expect(JSON.stringify(report)).not.toContain('fixture');
  expect(
    fetch.mock.calls
      .filter(([url]) => url.includes('/deploy_keys?'))
      .every(([, init]) => init.cache === 'no-store'),
  ).toBe(true);
  expect(await identifyPublicKey(wire(2).key)).toEqual({
    algorithm: 'ssh-ed25519',
    key: wire(2).key.split(' ').slice(0, 2).join(' '),
    fingerprint: report.keys[1].fingerprint,
  });
});
it('never pretends that unavailable protected branches are empty', async () => {
  const { state, project } = fixture();
  state.deniedProtection = true;
  expect((await readKeys(project, signal)).branches).toBeUndefined();
});
it.each([
  '',
  '-----BEGIN OPENSSH PRIVATE KEY-----',
  'ssh-rsa AAAA',
  'id_rsa.pub',
  `${wire(2).key}\n${wire(1).key}`,
  wire(1).key.replace('ssh-ed25519', 'ssh-rsa'),
  'ssh-ed25519 *(abc)',
  `${wire(1).key} PRIVATE KEY`,
])('rejects invalid single-line input %#', (value) => {
  expect(publicLine(value)).toBeUndefined();
});
it('rejects duplicate pages and swapped fingerprints', async () => {
  const { state, project } = fixture();
  state.repeat = true;
  state.keys.push(wire(3));
  await expect(readKeys(project, signal)).rejects.toMatchObject({
    key: 'deployKeys.changed',
  });
  await expect(
    parseKey({ ...wire(1), fingerprint_sha256: wire(2).fingerprint_sha256 }),
  ).rejects.toMatchObject({ key: 'deployKeys.changed' });
});
it('looks up an accessible project by exact path or id, never by URL', async () => {
  const { project } = fixture();
  const actor = 'gid://gitlab/User/8';
  for (const ref of ['team/tools', '#88', '88']) {
    const report = await readSource(project, ref, actor, signal);
    expect(report.keys[0].id).toBe(9);
    expect(report.source.fullPath).toBe('team/tools');
  }
  await expect(
    readSource(project, 'team/tools', 'gid://gitlab/User/9', signal),
  ).rejects.toMatchObject({ key: 'deployKeys.changed' });
  for (const ref of [
    '../admin',
    'team/./tools',
    'https://git.example.com/team/tools',
    '0',
    'root',
  ])
    await expect(readSource(project, ref, actor, signal)).rejects.toMatchObject(
      { key: 'deployKeys.denied' },
    );
});
