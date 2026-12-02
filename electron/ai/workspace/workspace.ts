import { createHash } from 'node:crypto';
import { access, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pruneExpiredCheckouts, removeCheckout, touchCheckout } from './cleanup';
import { type GitCredentials, GitError, runGit } from './git';

export interface ReviewWorkspaceRequest {
  repositoryUrl: string;
  revision: string;
  fetchRef?: string;
  credentials?: GitCredentials;
  cacheScope?: string;
}

const normalizeRequest = (request: ReviewWorkspaceRequest): ReviewWorkspaceRequest => {
  let repository: URL;
  try {
    repository = new URL(request.repositoryUrl);
  } catch {
    throw new Error('The review has no valid Git repository URL.');
  }
  if (
    repository.protocol !== 'https:' ||
    repository.username ||
    repository.password ||
    repository.search ||
    repository.hash ||
    repository.pathname.split('/').filter(Boolean).length < 2
  ) {
    throw new Error('The review needs an HTTPS Git repository URL without credentials.');
  }
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(request.revision)) {
    throw new Error('The review does not contain an exact Git commit SHA.');
  }
  if (
    request.fetchRef !== undefined &&
    (typeof request.fetchRef !== 'string' ||
      request.fetchRef.length > 1024 ||
      !/^refs\/(?:(?:merge-requests|pull)\/[1-9]\d*\/head|pull-requests\/[1-9]\d*\/from|heads\/[^\s:\u0000-\u001f\u007f]+)$/.test(
        request.fetchRef,
      ))
  ) {
    throw new Error('The Git review ref is not supported.');
  }
  if (
    request.credentials &&
    (typeof request.credentials.username !== 'string' ||
      !request.credentials.username ||
      request.credentials.username.includes(':') ||
      typeof request.credentials.token !== 'string' ||
      !request.credentials.token ||
      request.credentials.username.length > 1024 ||
      request.credentials.token.length > 16384)
  ) {
    throw new Error('The Git repository credentials are not valid.');
  }
  return { ...request, repositoryUrl: repository.href, revision: request.revision.toLowerCase() };
};

const exists = async (file: string) => {
  try {
    await access(file);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
};

const allowedFailure = (error: unknown) => error instanceof GitError && error.kind === 'failed';

export class ReviewWorkspaceCache {
  private readonly pending = new Map<string, Promise<unknown>>();
  private readonly cacheDirectory: string;
  private startupCleanup?: Promise<void>;

  constructor(cacheDirectory: string) {
    this.cacheDirectory = resolve(cacheDirectory);
  }

  async prepare(request: ReviewWorkspaceRequest, signal?: AbortSignal): Promise<string> {
    signal?.throwIfAborted();
    const input = normalizeRequest(request);
    // The app owns one cache instance. No worktree is active until this first sweep completes.
    this.startupCleanup ??= pruneExpiredCheckouts(this.cacheDirectory).catch(() => undefined);
    await this.startupCleanup;
    signal?.throwIfAborted();
    const key = createHash('sha256')
      .update(JSON.stringify([input.repositoryUrl, input.cacheScope, input.revision.length]))
      .digest('hex');
    const previous = this.pending.get(key);
    const operation = (previous ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => this.checkout(join(this.cacheDirectory, key), input, signal));
    this.pending.set(key, operation);
    try {
      return await operation;
    } finally {
      if (this.pending.get(key) === operation) this.pending.delete(key);
    }
  }

  private async checkout(
    directory: string,
    { repositoryUrl, revision, fetchRef, credentials }: ReviewWorkspaceRequest,
    signal?: AbortSignal,
  ) {
    signal?.throwIfAborted();
    const repository = join(directory, 'objects.git');
    const worktrees = join(directory, 'worktrees');
    const checkout = join(worktrees, revision);
    const git = (args: string[]) => runGit([`--git-dir=${repository}`, ...args], { signal });
    await mkdir(worktrees, { recursive: true, mode: 0o700 });
    if (!(await exists(join(repository, 'HEAD')))) {
      await runGit(
        [
          'init',
          '--bare',
          '--template=',
          ...(revision.length === 64 ? ['--object-format=sha256'] : []),
          '--',
          repository,
        ],
        { signal },
      );
    }

    if (await exists(join(checkout, '.git'))) {
      try {
        if ((await runGit(['-C', checkout, 'rev-parse', '--verify', 'HEAD'], { signal })) === revision) {
          await touchCheckout(checkout);
          return checkout;
        }
      } catch (error) {
        if (!allowedFailure(error)) throw error;
      }
    }

    const hasCommit = async () => {
      try {
        return (await git(['cat-file', '-t', revision])) === 'commit';
      } catch (error) {
        if (!allowedFailure(error)) throw error;
        return false;
      }
    };
    const fetch = async (ref: string, depth: number) => {
      try {
        await runGit(
          [
            `--git-dir=${repository}`,
            'fetch',
            `--depth=${depth}`,
            '--no-tags',
            '--no-recurse-submodules',
            '--no-auto-gc',
            '--',
            repositoryUrl,
            ref,
          ],
          { credentials, signal },
        );
      } catch (error) {
        if (!allowedFailure(error)) throw error;
      }
      return hasCommit();
    };
    if (!(await hasCommit()) && !(await fetch(revision, 1)) && !(fetchRef && (await fetch(fetchRef, 64)))) {
      throw new Error('Git could not fetch the exact review commit. Check repository access and try again.');
    }

    if (await exists(checkout)) {
      await removeCheckout(repository, checkout, signal);
    }
    await git(['worktree', 'prune', '--expire=now']);
    await git(['worktree', 'add', '--detach', '--', checkout, revision]);
    return checkout;
  }
}
