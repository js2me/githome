import { afterEach, describe, expect, it, vi } from 'vitest';
import { canDetach, canLink, canSync, type ForkChange } from '../contracts';
import { readFork } from '../read';
import { checkSource } from '../source';
import { saveFork, syncProgress } from '../write';
import {
  detach,
  fixture,
  scope,
  signal,
  sync,
  update,
  upstream,
} from './fixture';

afterEach(() => vi.unstubAllGlobals());
const current = async () => (await readFork(scope, undefined, signal)).report;

describe('Project fork operations', () => {
  it('submits one asynchronous merge of the upstream default into the selected branch', async () => {
    const { state, writes } = fixture();
    const { report } = await readFork(scope, 'feature/ä', signal);
    expect(report.comparison?.sourceBranch).toBe('stable');
    expect(canSync(report)).toBe(true);
    const result = await saveFork(scope, report, sync, signal);
    expect(result.outcome).toBe('pending');
    expect(writes).toEqual([
      {
        path: '/api/graphql',
        method: 'POST',
        redirect: 'error',
        date: null,
        body: {
          query: expect.stringContaining('projectSyncFork(input:$input)'),
          variables: {
            input: { projectPath: scope.fullPath, targetBranch: 'feature/ä' },
          },
        },
      },
    ]);
    state.busy = true;
    const refreshed = async () =>
      (await readFork(scope, report.branch, signal)).report;
    expect(syncProgress(report, await refreshed())).toBe('busy');
    state.busy = false;
    state.conflict = true;
    expect(syncProgress(report, await refreshed())).toBe('conflict');
    state.conflict = false;
    state.behind = 0;
    expect(syncProgress(report, await refreshed())).toBe('pending');
    state.targetSha = 'c'.repeat(40);
    expect(syncProgress(report, await refreshed())).toBe('synced');
    state.sourceSha = 'd'.repeat(40);
    expect(syncProgress(report, await refreshed())).toBe('pending');
  });
  it.each([0, 3])(
    'verifies synchronous completion when ahead by %i',
    async (ahead) => {
      const { state } = fixture();
      state.ahead = ahead;
      state.updateSha = true;
      expect(
        (await saveFork(scope, await current(), sync, signal)).outcome,
      ).toBe('synced');
    },
  );
  it.each([
    'actor',
    'role',
    'path',
    'archived',
    'pending',
    'sha',
    'upstreamSha',
    'hiding',
    'branch',
    'protection',
    'permission',
    'syncing',
    'conflict',
    'counts',
    'level',
    'source',
    'import',
    'target',
    'cancel',
    'draft',
    'token',
  ] as const)('aborts before writing if %s changes', async (kind) => {
    const { state, writes } = fixture();
    const report = await current();
    const clone = { ...scope, connection: { ...scope.connection } };
    let valid = true;
    const changes = {
      actor: { actor: 'gid://gitlab/User/3' },
      role: { role: { ...state.role, pushCode: false } },
      path: { fullPath: 'moved/project' },
      archived: { archived: true },
      pending: { pending: true },
      sha: { targetSha: 'c'.repeat(40) },
      upstreamSha: { sourceSha: 'c'.repeat(40) },
      hiding: { hidden: true },
      branch: { validBranch: false },
      protection: { protected: false },
      permission: { canPush: false },
      syncing: { busy: true },
      conflict: { conflict: true },
      counts: { behind: 7 },
      level: { level: 30 },
      source: { sourcePath: 'other/demo' },
      import: { importStatus: 'scheduled' },
      target: { self: true },
      cancel: {},
      draft: {},
      token: {},
    } satisfies Record<typeof kind, Partial<typeof state>>;
    Object.assign(state, changes[kind]);
    if (kind === 'cancel')
      state.before = () => {
        valid = false;
      };
    if (kind === 'draft')
      state.before = () => {
        report.branch = 'other';
      };
    if (kind === 'token')
      state.before = () => {
        clone.connection.gitToken = 'new';
      };
    await expect(
      saveFork(clone, report, sync, signal, () => valid),
    ).rejects.toThrow();
    expect(writes).toEqual([]);
  });
  it.each([
    'missing',
    'behind',
    'ahead',
    'busy',
    'conflict',
    'push',
    'permission',
    'hidden',
    'active',
  ] as const)('never offers sync with %s', async (reason) => {
    const { state, writes } = fixture();
    if (reason === 'missing') state.details = false;
    if (reason === 'ahead') state.ahead = null;
    if (reason === 'behind') state.behind = 0;
    if (reason === 'busy' || reason === 'conflict' || reason === 'hidden')
      state[reason] = true;
    if (reason === 'push') state.role.pushCode = false;
    if (reason === 'permission') state.canPush = false;
    if (reason === 'active') state.importStatus = 'failed';
    const report = await current();
    expect(canSync(report)).toBe(false);
    await expect(saveFork(scope, report, sync, signal)).rejects.toThrow();
    expect(writes).toEqual([]);
  });
  it.each([sync, detach, update])(
    'requires explicit consent for $type',
    async (change) => {
      const { writes } = fixture();
      const invalid =
        change.type === 'detach'
          ? { ...change, confirmation: 'other/name' }
          : { ...change, confirmed: false };
      await expect(
        saveFork(scope, await current(), invalid, signal),
      ).rejects.toThrow();
      expect(writes).toEqual([]);
    },
  );
  it('uses the server date on unlink and verifies that the project is independent', async () => {
    const { writes } = fixture();
    const next = await saveFork(scope, await current(), detach, signal);
    expect(next.report.forked).toBe(false);
    expect(canDetach(next.report)).toBe(false);
    expect(writes).toEqual([
      {
        method: 'DELETE',
        path: '/projects/7/fork',
        date: 'Sun, 01 Dec 2024 18:00:01 GMT',
        body: {},
        redirect: 'error',
      },
    ]);
  });
  it('writes only the default-target preference', async () => {
    const { writes } = fixture();
    const next = await saveFork(scope, await current(), update, signal);
    expect(next.report.targetSelf).toBe(true);
    expect(writes[0].body).toEqual({ mr_default_target_self: true });
    expect(writes[0].method).toBe('PUT');
  });
  it.each([
    'denied',
    'moved',
    'notAllowed',
    'namespace',
    'owner',
    'children',
    'wrong',
    'valid',
  ] as const)('checks both ends before linking (%s)', async (kind) => {
    const { state, writes } = fixture();
    state.linked = false;
    const report = await current();
    expect(canLink(report)).toBe(true);
    const source = await checkSource(
      scope,
      report,
      upstream.path_with_namespace,
      signal,
    );
    if (kind === 'denied') state.role.adminProject = false;
    if (kind === 'moved') state.sourceId = 10;
    if (kind === 'notAllowed') state.allowed = false;
    if (kind === 'namespace') state.namespace = 'elsewhere';
    if (kind === 'owner') state.level = 40;
    if (kind === 'children') state.count = 2;
    const change: ForkChange = {
      type: 'link',
      source,
      confirmation: kind === 'wrong' ? 'demo' : scope.fullPath,
    };
    const result = saveFork(scope, report, change, signal);
    if (kind === 'valid') {
      expect((await result).report.forked).toBe(true);
      expect(writes[0].path).toBe('/projects/7/fork/8');
      expect(writes[0].method).toBe('POST');
    } else {
      await expect(result).rejects.toThrow();
      expect(writes).toEqual([]);
    }
  });
  it.each([403, 404, 409, 412, 422, 429, 500])(
    'does not retry on %i',
    async (status) => {
      const { state, writes } = fixture();
      state.status = status;
      await expect(
        saveFork(scope, await current(), detach, signal),
      ).rejects.toThrow();
      expect(writes).toHaveLength(1);
    },
  );
  it.each(['ignore', 'failVerify', 'result', 'rate'] as const)(
    'fails closed on %s',
    async (kind) => {
      const { state, writes } = fixture();
      if (kind === 'ignore' || kind === 'failVerify') state[kind] = true;
      if (kind === 'result') state.reply = false;
      if (kind === 'rate')
        state.errors = ['This service has been called too many times.'];
      const change = kind === 'ignore' ? detach : sync;
      await expect(
        saveFork(scope, await current(), change, signal),
      ).rejects.toMatchObject({
        key: kind === 'rate' ? 'forks.limited' : 'forks.uncertain',
      });
      expect(writes).toHaveLength(1);
    },
  );
});
