import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type GitOptions, GitError, runGit } from './git';
import { ReviewWorkspaceCache, type ReviewWorkspaceRequest } from './workspace';

vi.mock('./git', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./git')>();
  return { ...actual, runGit: vi.fn(actual.runGit) };
});

const originalRunGit = (await vi.importActual<typeof import('./git')>('./git')).runGit;
const repositoryUrl = 'https://git.example.test/team/project.git';
const credentials = { username: 'oauth2', token: 'test-clone-token' };
const mockedGit = vi.mocked(runGit);

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}


describe('ReviewWorkspaceCache', () => {
  let temp: string;
  let source: string;
  let cache: ReviewWorkspaceCache;
  let firstRevision: string;
  let latestRevision: string;
  let directFetchAllowed: boolean;

  const gitAtSource = (...args: string[]) =>
    execFileSync(
      'git',
      [
        '-C',
        source,
        '-c',
        'user.name=Workspace Test',
        '-c',
        'user.email=workspace@example.test',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      { encoding: 'utf8' },
    ).trim();

  const fetchCalls = () => mockedGit.mock.calls.filter(([args]) => args.includes('fetch'));

  beforeEach(async () => {
    temp = await mkdtemp(join(tmpdir(), 'githome-review-test-'));
    source = join(temp, 'source');
    execFileSync('git', ['init', '--quiet', '--template=', '-b', 'feature', source]);
    await writeFile(join(source, 'tracked.txt'), 'first version\n');
    gitAtSource('add', 'tracked.txt');
    gitAtSource('commit', '--quiet', '-m', 'First revision');
    firstRevision = gitAtSource('rev-parse', 'HEAD');
    await writeFile(join(source, 'tracked.txt'), 'latest version\n');
    gitAtSource('commit', '--quiet', '-am', 'Latest revision');
    latestRevision = gitAtSource('rev-parse', 'HEAD');
    cache = new ReviewWorkspaceCache(join(temp, 'cache'));
    directFetchAllowed = true;
    mockedGit.mockClear();
    mockedGit.mockImplementation(async (args, options?: GitOptions) => {
      if (!args.includes('fetch')) return originalRunGit(args, options);

      expect(args.at(-2)).toBe(repositoryUrl);
      const ref = args.at(-1);
      if (!directFetchAllowed && ref !== 'refs/heads/feature') throw new GitError('failed');
      return originalRunGit(['-c', 'protocol.file.allow=always', ...args.slice(0, -2), source, ref], {
        signal: options?.signal,
      });
    });
  });

  afterEach(async () => {
    await rm(temp, { recursive: true, force: true });
  });

  it('pins a detached checkout to the reviewed SHA even when the branch moved', async () => {
    const checkout = await cache.prepare({ repositoryUrl, revision: firstRevision, credentials });

    expect(await readFile(join(checkout, 'tracked.txt'), 'utf8')).toBe('first version\n');
    expect(await originalRunGit(['-C', checkout, 'rev-parse', 'HEAD'])).toBe(firstRevision);
    expect(await originalRunGit(['-C', checkout, 'rev-parse', '--abbrev-ref', 'HEAD'])).toBe('HEAD');
    expect(fetchCalls()).toHaveLength(1);
    expect(fetchCalls()[0][1]?.credentials).toEqual(credentials);
    expect(mockedGit.mock.calls.filter(([args]) => !args.includes('fetch')).every(([, options]) => !options?.credentials)).toBe(
      true,
    );
    expect(await originalRunGit(['-C', checkout, 'config', '--local', '--list'])).not.toContain(credentials.token);
  });

  it('reuses a checkout across concurrent requests and isolates connections', async () => {
    const request = { repositoryUrl, revision: latestRevision, cacheScope: 'connection-1' };
    const [checkout, reused] = await Promise.all([cache.prepare(request), cache.prepare(request)]);

    expect(reused).toBe(checkout);
    expect(await new ReviewWorkspaceCache(join(temp, 'cache')).prepare(request)).toBe(checkout);
    expect(fetchCalls()).toHaveLength(1);
    expect(await cache.prepare({ ...request, cacheScope: 'connection-2' })).not.toBe(checkout);
    expect(fetchCalls()).toHaveLength(2);
  });

  it('checks the exact SHA when a server requires fetching by ref', async () => {
    directFetchAllowed = false;
    const missing = 'a'.repeat(40);
    const request = { repositoryUrl, revision: missing, fetchRef: 'refs/heads/feature' };

    await expect(cache.prepare(request)).rejects.toThrow('exact review commit');
    expect(fetchCalls().map(([args]) => args.at(-1))).toEqual([missing, request.fetchRef]);
    expect(mockedGit.mock.calls.some(([args]) => args.includes('worktree'))).toBe(false);

    const checkout = await cache.prepare({ ...request, revision: firstRevision });
    expect(await readFile(join(checkout, 'tracked.txt'), 'utf8')).toBe('first version\n');
    expect(fetchCalls()).toHaveLength(2);
  });

  it('protects active checkouts until every review using them completes', async () => {
    const request = { repositoryUrl, revision: firstRevision };
    const firstEntered = deferred<string>();
    const secondEntered = deferred<string>();
    const releaseFirst = deferred<void>();
    const releaseSecond = deferred<void>();
    const first = cache.useCheckout(request, undefined, async (checkout) => {
      firstEntered.resolve(checkout);
      await releaseFirst.promise;
    });
    const checkout = await firstEntered.promise;

    const second = cache.useCheckout(request, undefined, async (checkout) => {
      secondEntered.resolve(checkout);
      await releaseSecond.promise;
    });
    expect(await secondEntered.promise).toBe(checkout);
    const collect = async (active: string[]) => active;
    expect(await cache.maintain(collect)).toEqual([checkout]);

    releaseFirst.resolve();
    await first;
    expect(await cache.maintain(collect)).toEqual([checkout]);
    releaseSecond.resolve();
    await second;
    expect(await cache.maintain(collect)).toEqual([]);
  });

  it('waits for the worker before starting Git and allows cancellation while waiting', async () => {
    const scanStarted = deferred<void>();
    const releaseScan = deferred<void>();
    const scan = cache.maintain(async () => {
      scanStarted.resolve();
      await releaseScan.promise;
    });
    await scanStarted.promise;
    const request = { repositoryUrl, revision: firstRevision };
    const controller = new AbortController();
    const pending = cache.prepare(request, controller.signal);
    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(mockedGit).not.toHaveBeenCalled();
    const review = cache.prepare(request);
    expect(mockedGit).not.toHaveBeenCalled();
    releaseScan.resolve();
    await scan;
    expect(await readFile(join(await review, 'tracked.txt'), 'utf8')).toBe('first version\n');
  });

  it.each<Partial<ReviewWorkspaceRequest>>([
    { repositoryUrl: 'file:///tmp/repo.git' },
    { repositoryUrl: 'https://oauth2:secret@git.example.test/team/project.git' },
    { repositoryUrl: 'https://git.example.test/team/project.git?token=secret' },
    { revision: 'main' },
    { fetchRef: 'refs/heads/branch:refs/heads/local' },
  ])('rejects malformed checkout input before starting Git: %j', async (overrides) => {
    await expect(cache.prepare({ repositoryUrl, revision: firstRevision, ...overrides })).rejects.toThrow();
    expect(mockedGit).not.toHaveBeenCalled();
  });
});
