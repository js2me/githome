import type { LocalCloneRequest } from './clone';
import type { LocalCheckout, LocalCopyEntry, LocalResult } from './types';

export interface GitSnapshot {
  checkout: LocalCheckout;
  dirty: boolean;
  branches: {
    name: string;
    sha: string;
    merged: boolean;
    latest: string;
    inUse?: boolean;
  }[];
  latest: string;
  upstream: null | {
    sha: string;
    ahead: number;
    behind: number;
    incoming: string[];
  };
}

export interface LocalFetchRequest extends LocalCloneRequest {
  sshUrl?: string;
}

export type GitOperation =
  | { kind: 'status' }
  | { kind: 'fetch'; request: LocalFetchRequest; expected: LocalCheckout }
  | { kind: 'pull'; sha: string; expected: LocalCheckout }
  | {
      kind: 'switch' | 'delete' | 'create';
      branch: string;
      sha: string;
      expected: LocalCheckout;
      syncedHead?: string;
    };

export interface LocalDiscovery {
  root: string;
  checkouts: LocalCheckout[];
  skipped: number;
  limited: boolean;
}

export interface LocalSyncApi {
  findCopies(connectionId: string): Promise<LocalResult<LocalDiscovery | null>>;
  pickCopies(connectionId: string): Promise<LocalResult<LocalCheckout[]>>;
  registerCopy(
    id: string,
    projectId: number,
    connectionId: string,
  ): Promise<LocalResult<LocalCopyEntry>>;
  entries(connectionId: string): Promise<LocalResult<LocalCopyEntry[]>>;
  sync(id: string, operation: GitOperation): Promise<LocalResult<GitSnapshot>>;
}
