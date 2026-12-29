import type { LocalCloneRequest } from './clone';
import type { LocalCheckout, LocalCopyEntry, LocalResult } from './types';

export interface GitSnapshot {
  checkout: LocalCheckout;
  dirty: boolean;
  branches: { name: string; sha: string; merged: boolean; latest: string }[];
  latest: string;
  upstream: null | {
    sha: string;
    ahead: number;
    behind: number;
    incoming: string[];
  };
}

export type GitOperation =
  | { kind: 'status' }
  | { kind: 'fetch'; request: LocalCloneRequest; expected: LocalCheckout }
  | { kind: 'pull'; sha: string; expected: LocalCheckout }
  | {
      kind: 'switch' | 'delete' | 'create';
      branch: string;
      sha: string;
      expected: LocalCheckout;
    };

export interface LocalSyncApi {
  pickCopies(connectionId: string): Promise<LocalResult<LocalCheckout[]>>;
  registerCopy(
    id: string,
    projectId: number,
    connectionId: string,
  ): Promise<LocalResult<LocalCopyEntry>>;
  entries(connectionId: string): Promise<LocalResult<LocalCopyEntry[]>>;
  sync(id: string, operation: GitOperation): Promise<LocalResult<GitSnapshot>>;
}
