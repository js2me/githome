import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { syncCheckout } from './operations';
import { fetchTarget } from './fetch';
import { runGit } from '../../ai/workspace/git';

vi.mock('../../ai/workspace/git', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../ai/workspace/git')>();
  return { runGit: vi.fn(original.runGit) };
});
const entry = { id: '1', projectId: 42, connectionId: 'account', path: '' };
const request = {
  ...entry,
  gitlabUrl: 'https://example.org',
  projectPath: 'team/demo',
  token: 'test',
};
const git = (...args: string[]) =>
  execFileSync(
    'git',
    [
      '-C',
      entry.path,
      '-c',
      'user.name=test',
      '-c',
      'user.email=a@example.org',
      '-c',
      'commit.gpgsign=false',
      ...args,
    ],
    { encoding: 'utf8', stdio: 'pipe' },
  ).trim();
const status = () => syncCheckout(entry, { kind: 'status' });

beforeEach(async () => {
  entry.path = await mkdtemp(path.join(tmpdir(), 'githome-sync-'));
  git('init', '--template=', '-b', 'main');
  git('remote', 'add', 'origin', 'https://example.org/team/demo.git');
  git('commit', '--allow-empty', '-m', 'base');
  git('branch', 'topic');
  git('switch', '-c', 'new');
  await writeFile(path.join(entry.path, 'file'), 'data');
  git('add', 'file');
  git('commit', '-m', 'incoming');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('switch', 'main');
  git('branch', '--set-upstream-to=origin/main');
});
afterEach(async () => {
  await rm(entry.path, { recursive: true, force: true });
});

it('tracks incoming commits, fast forwards only clean copies and checks the snapshot', async () => {
  const { checkout: expected, upstream } = await status();
  expect(upstream).toMatchObject({
    behind: 1,
    ahead: 0,
    incoming: [expect.stringContaining('incoming')],
  });
  const operation = { kind: 'pull', expected, sha: upstream!.sha } as const;
  await writeFile(path.join(entry.path, 'untracked'), 'dirty');
  await expect(syncCheckout(entry, operation)).rejects.toThrow('checkoutChanged');
  await rm(path.join(entry.path, 'untracked'));
  expect((await syncCheckout(entry, operation)).upstream?.behind).toBe(0);
  expect(await readFile(path.join(entry.path, 'file'), 'utf8')).toBe('data');
  await expect(syncCheckout(entry, operation)).rejects.toThrow('checkoutChanged');
});

it('switches branches and deletes only inactive merged branches', async () => {
  const state = await status();
  const expected = state.checkout;
  const sha = state.upstream!.sha;
  await expect(
    syncCheckout(entry, { kind: 'delete', expected, branch: 'new', sha }),
  ).rejects.toThrow();
  const result = await syncCheckout(entry, {
    kind: 'delete',
    expected,
    branch: 'topic',
    sha: expected.head!,
  });
  expect(result.branches.some((b) => b.name === 'topic')).toBe(false);
  expect(
    (await syncCheckout(entry, { kind: 'switch', expected, branch: 'new', sha })).checkout.branch,
  ).toBe('new');
});

it('isolates HTTPS credentials and imports just the configured tracking ref', async () => {
  const { checkout: expected, upstream } = await status();
  expect(() => fetchTarget(expected, { ...request, projectPath: 'team/wrong' })).toThrow();
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  const remote = path.join(entry.path, '.git', 'fixture-remote');
  git('init', '--bare', '--template=', remote);
  git('push', remote, 'new:refs/heads/main');
  const sha = git(
    '-C',
    remote,
    'commit-tree',
    'main^{tree}',
    '-p',
    upstream!.sha,
    '-m',
    'server only',
  );
  git('-C', remote, 'update-ref', 'refs/heads/main', sha);
  expect(() => git('cat-file', '-e', sha)).toThrow();
  const original =
    await vi.importActual<typeof import('../../ai/workspace/git')>('../../ai/workspace/git');
  vi.mocked(runGit).mockImplementation(async (args, options) => {
    if (!options?.credentials) return original.runGit(args, options);
    expect(args).toContain('https://example.org/team/demo.git');
    expect(args[1]).not.toBe(entry.path);
    const transfer = args.map((arg) =>
      arg === 'https://example.org/team/demo.git' ? remote : arg,
    );
    return original.runGit(['-c', 'protocol.file.allow=always', ...transfer]);
  });
  const result = await syncCheckout(entry, { kind: 'fetch', request, expected });
  expect(result.upstream).toMatchObject({ behind: 2, sha });
  expect(git('log', '-1', '--format=%s', sha)).toBe('server only');
  expect(result.checkout.head).toBe(expected.head);
});

it('creates a local branch at the displayed commit and refuses unsafe names', async () => {
  const { checkout: expected } = await status();
  const op = { kind: 'create', sha: expected.head!, expected } as const;
  for (const branch of ['--force', 'bad..name', 'main']) {
    await expect(syncCheckout(entry, { ...op, branch })).rejects.toThrow();
  }
  const { checkout } = await syncCheckout(entry, { ...op, branch: 'feature/local' });
  expect(checkout).toMatchObject({ head: expected.head, branch: 'feature/local', tracking: null });
});

it('rejects a diverged upstream and a checkout in the middle of another operation', async () => {
  git('commit', '--allow-empty', '-m', 'local');
  const { checkout: expected, upstream } = await status();
  expect(upstream).toMatchObject({ ahead: 1, behind: 1 });
  await expect(syncCheckout(entry, { kind: 'pull', expected, sha: upstream!.sha })).rejects.toThrow(
    'checkoutChanged',
  );
  await writeFile(path.join(entry.path, '.git', 'MERGE_HEAD'), upstream!.sha + '\n');
  expect((await status()).dirty).toBe(true);
});
