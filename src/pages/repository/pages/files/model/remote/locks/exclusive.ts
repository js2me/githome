import {
  buildGitlabRequestHeaders,
  GitLabApiError,
  resolveGitlabRequestUrl,
} from '@/shared/api/gitlab/client';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { encodeBytes } from '../edit';
import { encodePath } from '../folders/path';
import type { RemoteRepository } from '../repository';
import { type LockTarget, pathLockUrl } from './path-locks';

export interface ExclusiveLock {
  id: string;
  path: string;
  locked_at: string;
  owner?: { name: string } | null;
}
interface Payload {
  locks?: ExclusiveLock[];
  ours?: ExclusiveLock[];
  theirs?: ExclusiveLock[];
  next_cursor?: string | null;
  lock?: ExclusiveLock;
}

const mediaType = 'application/vnd.git-lfs+json';
const invalid = () => new LocalizedError('files.lockChanged');

function checked(lock: ExclusiveLock | undefined, path: string) {
  if (
    !lock ||
    typeof lock.id !== 'string' ||
    !/^[1-9]\d*$/.test(lock.id) ||
    lock.path !== path ||
    !Number.isFinite(Date.parse(lock.locked_at)) ||
    (lock.owner != null && typeof lock.owner.name !== 'string')
  )
    throw invalid();
  return lock;
}

export function sameExclusive(a: ExclusiveLock, b: ExclusiveLock) {
  return (
    a.id === b.id &&
    a.path === b.path &&
    a.locked_at === b.locked_at &&
    a.owner?.name === b.owner?.name
  );
}

// Only the configured GitLab origin may receive credentials. The project path
// is checked against its numeric ID before preparing a Git HTTP request.
export class ExclusiveLocks {
  constructor(
    private readonly api: RemoteRepository,
    private readonly target: LockTarget,
    private readonly username: string,
  ) {}
  private async request(suffix: string, body?: unknown) {
    const {
      signal,
      connection: { gitlabUrl, gitToken },
    } = this.api;
    if (
      !this.username ||
      this.username.includes(':') ||
      !gitToken ||
      this.target.directory ||
      !pathLockUrl(gitlabUrl, this.target)
    )
      throw invalid();
    const path = `/${encodePath(this.target.project)}.git/info/lfs/locks${suffix}`;
    const auth = encodeBytes(
      new TextEncoder().encode(`${this.username}:${gitToken}`),
    );
    signal.throwIfAborted();
    const response = await fetch(resolveGitlabRequestUrl(gitlabUrl, path), {
      signal,
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      method: body === undefined ? 'GET' : 'POST',
      headers: buildGitlabRequestHeaders(gitlabUrl, {
        Accept: mediaType,
        'Content-Type': mediaType,
        Authorization: `Basic ${auth}`,
      }),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) throw new GitLabApiError(response.status);
    const type = response.headers
      .get('content-type')
      ?.split(';')[0]
      .trim()
      .toLowerCase();
    if (type !== mediaType && type !== 'application/json') throw invalid();
    return (await response.json()) as Payload;
  }
  async read() {
    const list = await this.request(
      `?${new URLSearchParams({ path: this.target.path })}`,
    );
    if (!Array.isArray(list.locks) || list.next_cursor || list.locks.length > 1)
      throw invalid();
    return list.locks.length ? checked(list.locks[0], this.target.path) : null;
  }

  // Owner names are display labels. Only the protocol's ours/theirs partition
  // establishes whether this credential owns a lock.
  async ours(lock: ExclusiveLock) {
    const seen = new Set<string>();
    let cursor: string | undefined;
    do {
      const { ours, theirs, next_cursor } = await this.request('/verify', {
        cursor,
      });
      if (!Array.isArray(ours) || !Array.isArray(theirs)) throw invalid();
      const matches = (row: ExclusiveLock) =>
        row?.path === this.target.path || row?.id === lock.id;
      const mine = ours.filter(matches);
      const other = theirs.filter(matches);
      if (mine.length + other.length > 1) throw invalid();
      const row = mine[0] ?? other[0];
      if (row) {
        if (!sameExclusive(lock, checked(row, this.target.path)))
          throw invalid();
        return !!mine.length;
      }
      if (
        !next_cursor ||
        typeof next_cursor !== 'string' ||
        seen.has(next_cursor)
      )
        throw invalid();
      seen.add(next_cursor);
      cursor = next_cursor;
    } while (cursor);
    throw invalid();
  }

  async change(previous: ExclusiveLock | null) {
    const response = previous
      ? await this.request(
          `/${checked(previous, this.target.path).id}/unlock`,
          { force: false },
        )
      : await this.request('', { path: this.target.path });
    const lock = checked(response.lock, this.target.path);
    if (previous && !sameExclusive(previous, lock)) throw invalid();
    return lock;
  }
}
