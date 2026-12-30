import { onlineManager } from '@tanstack/query-core';
import { afterEach, expect, it, vi } from 'vitest';
import { applyCommit, type CommitIntent, checkCommit } from './apply';

const target = {
  sha: 'a'.repeat(40),
  projectId: 7,
  connection: {
    id: 'selected',
    gitlabUrl: 'https://gitlab.example',
    gitToken: 'mock-private-header',
  },
};
const signal = new AbortController().signal;
const head = 'b'.repeat(40);
const result = 'c'.repeat(40);
const intent: CommitIntent = {
  action: 'cherry_pick',
  branch: 'release/1.2',
  message: 'Custom',
};
function fixture() {
  const state = {
    version: '19.7.0-ee',
    archived: false,
    canPush: true as boolean | undefined,
    protected: false,
    head,
    name: intent.branch,
    dry: { dry_run: 'success' } as Record<string, unknown>,
    created: { id: result } as Record<string, unknown>,
    fail: 0,
    writes: [] as { path: string; body: Record<string, unknown> }[],
  };
  const request = vi.fn<typeof fetch>(async (url, init) => {
    const path = new URL(String(url), 'https://gitlab.example').pathname
      .split('/api/v4')
      .at(-1)!;
    if (init?.method === 'POST') {
      const body = JSON.parse(String(init.body));
      state.writes.push({ path, body });
      if (state.fail)
        return Response.json(
          { error_code: 'conflict' },
          { status: state.fail },
        );
      return Response.json(body.dry_run ? state.dry : state.created);
    }
    expect(init?.cache).toBe('no-store');
    if (path === '/version') return Response.json({ version: state.version });
    if (path === '/projects/7')
      return Response.json({ id: 7, archived: state.archived });
    if (path === '/projects/7/repository/branches/release%2F1.2')
      return Response.json({
        name: state.name,
        commit: { id: state.head },
        can_push: state.canPush,
        protected: state.protected,
        default: false,
      });
    throw new Error(path);
  });
  vi.stubGlobal('fetch', request);
  return { state, request };
}
afterEach(() => {
  vi.unstubAllGlobals();
  onlineManager.setOnline(true);
});

it.each(['cherry_pick', 'revert'] as const)(
  'previews %s before an explicit confirmation, then creates a commit once',
  async (action) => {
    const { state, request } = fixture();
    const plan = await checkCommit(target, { ...intent, action }, signal);
    expect(plan).toMatchObject({ dryRun: true, head, protected: false });
    const path = `/projects/7/repository/commits/${target.sha}/${action}`;
    const body =
      action === 'revert'
        ? { branch: intent.branch }
        : { branch: intent.branch, message: intent.message };
    expect(state.writes).toEqual([{ path, body: { ...body, dry_run: true } }]);
    expect(await applyCommit(target, plan, signal)).toBe(result);
    expect(state.writes[1]).toEqual({ path, body });
    expect(
      request.mock.calls.filter(([url]) => String(url).includes('/branches/')),
    ).toHaveLength(2);
  },
);

it.each(['13.2.0', '19.7.0-pre', 'unavailable'])(
  'never probes an unsupported or unverified server with a POST (%s)',
  async (version) => {
    const { state } = fixture();
    state.version = version;
    const plan = await checkCommit(
      target,
      { ...intent, message: undefined },
      signal,
    );
    expect(plan.dryRun).toBe(false);
    expect(state.writes).toEqual([]);
    await expect(checkCommit(target, intent, signal)).rejects.toMatchObject({
      key: 'commits.customMessageUnavailable',
    });
    expect(state.writes).toEqual([]);
  },
);

it('supports dry run on GitLab 13.3 without a custom message', async () => {
  const { state } = fixture();
  state.version = '13.3.0';
  const plan = await checkCommit(
    target,
    { ...intent, message: undefined },
    signal,
  );
  expect(plan.dryRun).toBe(true);
  expect(state.writes[0].body).toEqual({
    dry_run: true,
    branch: intent.branch,
  });
});

it.each([
  'head',
  'protection',
  'denied',
  'missing',
  'archive',
  'name',
  'credentials',
  'commit',
  'project',
  'offline',
  'abort',
] as const)('invalidates a reviewed plan when %s changes', async (reason) => {
  const { state } = fixture();
  const plan = await checkCommit(target, intent, signal);
  const active = { ...target };
  const controller = new AbortController();
  if (reason === 'head') state.head = 'd'.repeat(40);
  if (reason === 'protection') state.protected = true;
  if (reason === 'denied') state.canPush = false;
  if (reason === 'missing') state.canPush = undefined;
  if (reason === 'archive') state.archived = true;
  if (reason === 'name') state.name = 'release/other';
  if (reason === 'credentials')
    active.connection = { ...target.connection, id: 'another' };
  if (reason === 'commit') active.sha = 'd'.repeat(40);
  if (reason === 'project') active.projectId = 8;
  if (reason === 'offline') onlineManager.setOnline(false);
  if (reason === 'abort') controller.abort();
  await expect(applyCommit(active, plan, controller.signal)).rejects.toThrow();
  expect(state.writes).toHaveLength(1);
  expect(state.writes[0].body.dry_run).toBe(true);
});
it.each(['', '..', '.', '-branch', 'main '])(
  'does not preview invalid branch %s',
  async (branch) => {
    const { state } = fixture();
    await expect(
      checkCommit(target, { ...intent, branch }, signal),
    ).rejects.toMatchObject({ key: 'commits.invalidTarget' });
    expect(state.writes).toEqual([]);
  },
);
it('requires can_push from the target branch before the first POST', async () => {
  const { state } = fixture();
  state.canPush = false;
  await expect(checkCommit(target, intent, signal)).rejects.toMatchObject({
    key: 'commits.noPermission',
  });
  expect(state.writes).toEqual([]);
});
it('does not turn a rejected or malformed dry run into a real commit', async () => {
  const { state } = fixture();
  state.fail = 400;
  await expect(checkCommit(target, intent, signal)).rejects.toMatchObject({
    key: 'commits.conflict',
  });
  state.fail = 0;
  state.dry = { dry_run: 'error' };
  await expect(checkCommit(target, intent, signal)).rejects.toMatchObject({
    key: 'commits.checkFailed',
  });
  state.dry = { id: result };
  await expect(checkCommit(target, intent, signal)).rejects.toMatchObject({
    key: 'commits.uncertain',
  });
  expect(state.writes.every(({ body }) => body.dry_run)).toBe(true);
});
it('does not report success for an ambiguous response or retry a failed write', async () => {
  const { state } = fixture();
  const plan = await checkCommit(target, intent, signal);
  state.created = {};
  await expect(applyCommit(target, plan, signal)).rejects.toMatchObject({
    key: 'commits.uncertain',
  });
  expect(state.writes).toHaveLength(2);
});
