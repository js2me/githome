import { createHash } from 'node:crypto';
import { access, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { removeCheckout, touchCheckout } from './cleanup';
import { type GitCredentials, GitError, runGit } from './git';

export interface ReviewWorkspaceRequest {
  repositoryUrl: string;
  revision: string;
  fetchRef?: string;
  push?: { repositoryUrl: string; branch: string };
  credentials?: GitCredentials;
  cacheScope?: string;
}

const normalizeUrl = (url: string) => {
  let repository: URL;
  try {
    repository = new URL(url);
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
  return repository;
};

const normalizeRequest = (request: ReviewWorkspaceRequest): ReviewWorkspaceRequest => {
  const repository = normalizeUrl(request.repositoryUrl);
  const push = request.push && normalizeUrl(request.push.repositoryUrl);
  if (push && push.origin !== repository.origin) {
    throw new Error('The source branch must be on the same Git server.');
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
  return {
    ...request,
    repositoryUrl: repository.href,
    revision: request.revision.toLowerCase(),
    ...(push && request.push && { push: { ...request.push, repositoryUrl: push.href } }),
  };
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

// Wait through a failed sweep, but let a cancelled review stop waiting promptly.
function waitForMaintenance(maintenance: Promise<unknown>, signal?: AbortSignal) {
  if (!signal) return maintenance.then(() => undefined, () => undefined);
  return new Promise<void>((resolve, reject) => {
    const detach = () => signal.removeEventListener('abort', abort);
    const finish = () => {
      detach();
      resolve();
    };
    const abort = () => {
      detach();
      reject(signal.reason);
    };
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    void maintenance.then(finish, finish);
  });
}

export class ReviewWorkspaceCache {
  private readonly pending = new Map<string, Promise<unknown>>();
  private readonly cacheDirectory: string;
  private readonly inUse = new Map<string, number>();
  private maintenance?: Promise<unknown>;

  constructor(cacheDirectory: string) {
    this.cacheDirectory = resolve(cacheDirectory);
  }

  prepare(request: ReviewWorkspaceRequest, signal?: AbortSignal): Promise<string> {
    return this.useCheckout(request, signal, (checkout) => checkout);
  }

  // Reserve the path before starting Git and retain the lease until Codex ends its turn.
  async useCheckout<T>(
    request: ReviewWorkspaceRequest,
    signal: AbortSignal | undefined,
    use: (checkout: string) => T | Promise<T>,
  ): Promise<T> {
    signal?.throwIfAborted();
    const input = normalizeRequest(request);
    while (this.maintenance) {
      await waitForMaintenance(this.maintenance, signal);
    }
    signal?.throwIfAborted();
    const key = createHash('sha256')
      .update(JSON.stringify([input.repositoryUrl, input.cacheScope, input.revision.length]))
      .digest('hex');
    const directory = join(this.cacheDirectory, key);
    const targetKey = input.push && createHash('sha256')
      .update(JSON.stringify([input.push.repositoryUrl, input.push.branch])).digest('hex');
    const name = targetKey ? `${input.revision}-edit-${targetKey}` : input.revision;
    const path = join(directory, 'worktrees', name);
    if (input.push && this.inUse.has(path)) {
      throw new Error('Wait for the current Codex turn in this source branch.');
    }
    this.inUse.set(path, (this.inUse.get(path) ?? 0) + 1);
    let checkout: string | undefined;
    try {
      checkout = await this.prepareCheckout(key, directory, name, input, signal);
      signal?.throwIfAborted();
      return await use(checkout);
    } finally {
      if (checkout) await touchCheckout(checkout);
      const count = this.inUse.get(path) ?? 1;
      if (count === 1) this.inUse.delete(path);
      else this.inUse.set(path, count - 1);
    }
  }

  maintain<T>(run: (protectedWorktrees: string[]) => Promise<T>): Promise<T> {
    const previous = this.maintenance ?? Promise.resolve();
    const cleanup = previous.catch(() => undefined).then(() => run([...this.inUse.keys()]));
    const barrier = cleanup.finally(() => {
      if (this.maintenance === barrier) this.maintenance = undefined;
    });
    this.maintenance = barrier;
    return barrier;
  }

  private async prepareCheckout(
    key: string,
    directory: string,
    name: string,
    input: ReviewWorkspaceRequest,
    signal?: AbortSignal,
  ) {
    const previous = this.pending.get(key);
    const operation = (previous ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => this.checkout(directory, name, input, signal));
    this.pending.set(key, operation);
    try {
      return await operation;
    } finally {
      if (this.pending.get(key) === operation) this.pending.delete(key);
    }
  }

  private async checkout(
    directory: string,
    name: string,
    { repositoryUrl, revision, fetchRef, credentials, push }: ReviewWorkspaceRequest,
    signal?: AbortSignal,
  ) {
    signal?.throwIfAborted();
    const repository = join(directory, 'objects.git');
    const worktrees = join(directory, 'worktrees');
    const checkout = join(worktrees, name);
    if (push) await runGit(['check-ref-format', `refs/heads/${push.branch}`], { signal });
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
        const head = await runGit(['-C', checkout, 'rev-parse', '--verify', 'HEAD'], { signal });
        if (head !== revision && push) {
          await git(['merge-base', '--is-ancestor', revision, head]);
        }
        if (head === revision || push) {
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
      if (push) throw new Error('The editable checkout could not be opened. Its files were preserved.');
      await removeCheckout(repository, checkout, signal);
    }
    await git(['worktree', 'prune', '--expire=now']);
    await git(['worktree', 'add', '--detach', '--', checkout, revision]);
    return checkout;
  }
}
