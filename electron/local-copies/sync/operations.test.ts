import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, rename, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { inspectCheckout } from '../checkout';
import { syncCheckout } from './operations';
import { fetchTarget } from './fetch';
import { runGit } from '../../ai/workspace/git';

vi.mock('../checkout', async (importOriginal) => {
  const original = await importOriginal<typeof import('../checkout')>();
  return { ...original, inspectCheckout: vi.fn(original.inspectCheckout) };
});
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

async function useRemote(remote: string, afterDownload?: () => void | Promise<void>) {
  const original =
    await vi.importActual<typeof import('../../ai/workspace/git')>('../../ai/workspace/git');
  vi.mocked(runGit).mockImplementation(async (args, options) => {
    if (!options?.credentials) return original.runGit(args, options);
    expect(args).toContain('https://example.org/team/demo.git');
    expect(args[1]).not.toBe(entry.path);
    const transfer = args.map((arg) =>
      arg === 'https://example.org/team/demo.git' ? remote : arg,
    );
    const result = await original.runGit(['-c', 'protocol.file.allow=always', ...transfer]);
    await afterDownload?.();
    return result;
  });
}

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
  vi.resetAllMocks();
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

it('requires the same synchronized HEAD throughout a batch deletion', async () => {
  const { checkout: expected } = await status();
  const operation = {
    kind: 'delete', expected, branch: 'topic', sha: expected.head!, syncedHead: expected.head!,
  } as const;
  await expect(syncCheckout(entry, operation)).rejects.toThrow('checkoutChanged');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  const original = await vi.importActual<typeof import('../checkout')>('../checkout');
  let reads = 0;
  vi.mocked(inspectCheckout).mockImplementation(async (copy) => {
    const result = await original.inspectCheckout(copy);
    if (++reads === 3) git('update-ref', 'refs/remotes/origin/main', 'new');
    return result;
  });
  await expect(syncCheckout(entry, operation)).rejects.toThrow('checkoutChanged');
  expect(git('rev-parse', 'topic')).toBe(expected.head);
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  await syncCheckout(entry, operation);
  expect(git('branch', '--list', 'topic')).toBe('');
});

it('excludes a branch checked out in another worktree from cleanup', async () => {
  const linked = path.join(entry.path, '.git', 'linked-test');
  git('worktree','add','--',linked,'topic');
  try {
    const { checkout: expected, branches } = await status();
    expect(branches.find(item => item.name === 'topic')).toMatchObject({merged:true,inUse:true});
    await expect(syncCheckout(entry, {kind:'delete',expected,branch:'topic',sha:expected.head!})).rejects.toThrow('checkoutChanged');
    expect(git('-C',linked,'branch','--show-current')).toBe('topic');
  } finally {
    expect(git('-C',linked,'status','--porcelain')).toBe('');
    git('worktree','remove',linked);
  }
  expect((await status()).branches.find(item => item.name === 'topic')?.inUse).toBeFalsy();
});

it('keeps symbolic branches out of merged branch cleanup', async () => {
  git('symbolic-ref', 'refs/heads/alias', 'refs/heads/topic');
  const { checkout: expected, branches } = await status();
  expect(branches.find(item => item.name === 'alias')?.inUse).toBe(true);
  await expect(syncCheckout(entry, {kind:'delete',expected,branch:'alias',sha:expected.head!})).rejects.toThrow('checkoutChanged');
  expect(git('rev-parse','alias')).toBe(expected.head);
  expect(git('rev-parse','topic')).toBe(expected.head);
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
  await useRemote(remote);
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

it.each(['remote', 'head', 'tracking', 'folder', 'symbolic', 'external fetch'])(
  'stops before importing when the %s changes during the download',
  async (change) => {
    const { checkout: expected, upstream } = await status();
    const ref = 'refs/remotes/origin/main';
    const remote = path.join(entry.path, '.git', 'fixture-remote');
    git('init', '--bare', '--template=', remote);
    git('push', remote, 'main:refs/heads/main');
    let preserved = upstream!.sha;
    await useRemote(remote, async () => {
      switch (change) {
        case 'remote':
          git('remote', 'set-url', 'origin', 'https://example.org/other/project.git');
          break;
        case 'head':
          git('switch', 'topic');
          break;
        case 'tracking':
          git('config', 'branch.main.merge', 'refs/heads/release');
          break;
        case 'folder': {
          const dir = path.join(entry.path, '.git', 'objects');
          await rename(dir, dir + '-old');
          await cp(dir + '-old', dir, { recursive: true });
          break;
        }
        case 'symbolic':
          git('symbolic-ref', ref, 'refs/heads/new');
          break;
        case 'external fetch':
          preserved = git('commit-tree', 'new^{tree}', '-p', 'new', '-m', 'external');
          git('update-ref', ref, preserved);
          break;
      }
    });
    await expect(syncCheckout(entry, { kind: 'fetch', request, expected })).rejects.toThrow(
      'checkoutChanged',
    );
    expect(git('rev-parse', ref)).toBe(preserved);
    expect(git('rev-parse', 'new')).toBe(upstream!.sha);
  },
);

it('creates a missing tracking ref and keeps a deleted server branch unverified', async () => {
  const { checkout: expected, upstream } = await status();
  git('update-ref', '-d', 'refs/remotes/origin/main');
  const remote = path.join(entry.path, '.git', 'fixture-remote');
  git('init', '--bare', '--template=', remote);
  await useRemote(remote);
  await expect(syncCheckout(entry, { kind: 'fetch', request, expected })).rejects.toThrow();
  expect((await status()).upstream).toBeNull();
  git('push', remote, 'new:refs/heads/main');
  const result = await syncCheckout(entry, { kind: 'fetch', request, expected });
  expect(result.upstream).toEqual(upstream);
});

it('uses the advertised SSH clone host and port for a prefixed GitLab web instance', async () => {
  const sshUrl = 'ssh://git@ssh.example.org:2222/team/demo.git';
  git('remote', 'set-url', 'origin', sshUrl);
  const { checkout } = await status();
  const prefixed = { ...request, gitlabUrl: 'https://example.org/gitlab', sshUrl };
  expect(fetchTarget(checkout, prefixed).url).toBe('https://example.org/gitlab/team/demo.git');
  for (const wrong of [undefined, sshUrl.replace('2222', '22'), sshUrl.replace('demo', 'other')])
    expect(() => fetchTarget(checkout, { ...prefixed, sshUrl: wrong })).toThrow('checkoutChanged');
  git('remote', 'set-url', 'origin', 'git@example.org:team/demo.git');
  const sameHost = await status();
  expect(fetchTarget(sameHost.checkout, { ...prefixed, sshUrl: undefined }).url)
    .toBe('https://example.org/gitlab/team/demo.git');
});

it.each(['delete', 'switch'] as const)('rechecks the target SHA just before %s', async (kind) => {
  git('commit', '--allow-empty', '-m', 'next');
  const { checkout: expected } = await status();
  const sha = git('rev-parse', 'topic');
  const original = await vi.importActual<typeof import('../checkout')>('../checkout');
  let reads = 0;
  vi.mocked(inspectCheckout).mockImplementation(async (copy) => {
    const result = await original.inspectCheckout(copy);
    if (++reads === 3) git('update-ref', 'refs/heads/topic', 'HEAD');
    return result;
  });
  await expect(syncCheckout(entry, { kind, expected, branch: 'topic', sha })).rejects.toThrow(
    'checkoutChanged',
  );
  expect(git('rev-parse', 'topic')).toBe(expected.head);
  expect(git('branch', '--show-current')).toBe('main');
});

it('never cleans up after the tracking remote is removed', async () => {
  git('config', '--remove-section', 'remote.origin');
  const { checkout: expected } = await status();
  expect(expected.tracking?.remote).toBe('origin');
  expect(expected.remotes).toEqual([]);
  await expect(
    syncCheckout(entry, { kind: 'delete', expected, branch: 'topic', sha: expected.head! }),
  ).rejects.toThrow('checkoutChanged');
  expect(git('rev-parse', 'topic')).toBe(expected.head);
});

function installTestFilter(name = 'demo') {
  git('config', `filter.${name}.process`, '');
  git('config', `filter.${name}.clean`, 'echo clean >.git/ran-filter && cat');
  git('config', `filter.${name}.smudge`, 'echo smudge >.git/ran-filter && cat');
  git('config', `filter.${name}.required`, 'true');
}

it('stops before status if a filter name cannot be overridden unambiguously', async () => {
  await writeFile(path.join(entry.path, '.gitattributes'), 'local filter=demo=custom\n');
  await writeFile(path.join(entry.path, 'local'), 'test');
  git('add', '.gitattributes', 'local');
  git('commit', '-m', 'configure a filter');
  installTestFilter('demo=custom');
  await writeFile(path.join(entry.path, 'local'), 'edit');
  await expect(status()).rejects.toThrow('checkoutFilter');
  await expect(readFile(path.join(entry.path, '.git/ran-filter'))).rejects.toMatchObject({ code: 'ENOENT' });
});

it.each(['pull', 'switch'] as const)(
  'blocks %s before a new nested attributes file can leave a raw blob on disk',
  async (kind) => {
    const dir = path.join(entry.path, 'assets');
    git('switch', 'new');
    await mkdir(dir);
    await writeFile(path.join(dir, '.gitattributes'), '*.bin filter=demo\n');
    await writeFile(path.join(dir, 'большой файл.bin'), 'stored representation');
    git('add', 'assets');
    git('commit', '-m', 'add new filter and data together');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('switch', 'main');
    installTestFilter();
    const { checkout: expected, upstream } = await status();
    const sha = upstream!.sha;
    const index = await readFile(path.join(entry.path, '.git/index'));
    const operation = kind === 'pull'
      ? { kind, expected, sha }
      : { kind, expected, sha, branch: 'new' };
    await expect(syncCheckout(entry, operation)).rejects.toThrow('checkoutFilter');
    expect(await readFile(path.join(entry.path, '.git/index'))).toEqual(index);
    expect((await status()).checkout).toEqual(expected);
    await expect(readFile(path.join(dir, 'большой файл.bin'))).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(readFile(path.join(entry.path, '.git/ran-filter'))).rejects.toMatchObject({ code: 'ENOENT' });
  },
);

it('checks current filter rules even if the target removes them', async () => {
  await writeFile(path.join(entry.path, '.gitattributes'), 'file filter=demo\n');
  git('add', '.gitattributes');
  git('commit', '-m', 'local attributes');
  installTestFilter();
  const { checkout: expected } = await status();
  await expect(syncCheckout(entry, {
    kind: 'switch', expected, sha: git('rev-parse', 'new'), branch: 'new',
  })).rejects.toThrow('checkoutFilter');
  expect((await status()).checkout).toEqual(expected);
  await expect(readFile(path.join(entry.path, '.git/ran-filter'))).rejects.toMatchObject({ code: 'ENOENT' });
});

it('honors local LFS attributes even if neither commit has a .gitattributes file', async () => {
  const info = path.join(entry.path, '.git/info');
  await mkdir(info, { recursive: true });
  await writeFile(path.join(info, 'attributes'), 'file filter=lfs\n');
  installTestFilter('lfs');
  const { checkout: expected, upstream } = await status();
  await expect(syncCheckout(entry, {
    kind: 'pull', expected, sha: upstream!.sha,
  })).rejects.toThrow('checkoutFilter');
  expect((await status()).checkout).toEqual(expected);
  await expect(readFile(path.join(entry.path, 'file'))).rejects.toMatchObject({ code: 'ENOENT' });
  await expect(readFile(path.join(entry.path, '.git/ran-filter'))).rejects.toMatchObject({ code: 'ENOENT' });
});

it.each(['pull', 'switch'] as const)(
  'allows %s with unrelated configured filters and an explicit -filter override',
  async (kind) => {
    git('switch', 'new');
    await writeFile(path.join(entry.path, '.gitattributes'), '*.bin filter=demo\nfile -filter\n');
    git('add', '.gitattributes');
    git('commit', '-m', 'unrelated rules');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('switch', 'main');
    installTestFilter();
    installTestFilter('lfs');
    const { checkout: expected, upstream } = await status();
    const sha = upstream!.sha;
    const operation = kind === 'pull'
      ? { kind, expected, sha }
      : { kind, expected, sha, branch: 'new' };
    const result = await syncCheckout(entry, operation);
    expect(result.checkout.head).toBe(sha);
    expect(await readFile(path.join(entry.path, 'file'), 'utf8')).toBe('data');
    await expect(readFile(path.join(entry.path, '.git/ran-filter'))).rejects.toMatchObject({ code: 'ENOENT' });
  },
);

it('ignores branch squash options for fast-forward without modifying the saved preference', async () => {
  git('config', 'branch.main.mergeOptions', '--squash');
  const { checkout: expected, upstream } = await status();
  const result = await syncCheckout(entry, { kind: 'pull', expected, sha: upstream!.sha });
  expect(result.checkout.head).toBe(upstream!.sha);
  expect(result.dirty).toBe(false);
  expect(git('config', 'branch.main.mergeOptions')).toBe('--squash');
});

it('refuses a fast-forward if another process changed the upstream during preflight', async () => {
  const { checkout: expected, upstream } = await status();
  const original = await vi.importActual<typeof import('../checkout')>('../checkout');
  let reads = 0;
  vi.mocked(inspectCheckout).mockImplementation(async (copy) => {
    const result = await original.inspectCheckout(copy);
    if (++reads === 3) git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    return result;
  });
  await expect(syncCheckout(entry, {
    kind: 'pull', expected, sha: upstream!.sha,
  })).rejects.toThrow('checkoutChanged');
  expect(git('rev-parse', 'HEAD')).toBe(expected.head);
  expect(git('rev-parse', 'refs/remotes/origin/main')).toBe(expected.head);
});
