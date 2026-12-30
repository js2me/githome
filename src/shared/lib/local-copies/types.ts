export interface LocalCopyScope {
  connectionId: string;
  projectId: number;
}

export interface LocalCopyEntry extends LocalCopyScope {
  id: string;
  path: string;
}

export interface LocalRemote {
  name: string;
  transport: 'web' | 'ssh';
  host: string;
  origin?: string;
  port?: string;
  path: string;
}

export interface LocalCheckout {
  entry: LocalCopyEntry;
  branch: string | null;
  head: string | null;
  tracking: { remote: string; branch: string } | null;
  remotes: LocalRemote[];
}

export type LocalChangeGroup = 'staged' | 'unstaged';
export interface LocalChange {
  group: LocalChangeGroup;
  path: string;
  oldPath?: string;
  status:
    | 'renamed'
    | 'added'
    | 'modified'
    | 'deleted'
    | 'untracked'
    | 'conflict';
}

export type LocalFileResult =
  | { kind: 'text'; text: string }
  | { kind: 'binary' | 'tooLarge' | 'unavailable' };

export type LocalErrorCode =
  | 'cloneExists'
  | 'cloneFailed'
  | 'cloneHttps'
  | 'checkoutChanged'
  | 'checkoutFilter'
  | 'comparisonBase'
  | 'gitMissing'
  | 'notRepository'
  | 'folderUnavailable'
  | 'gitFailed'
  | 'tooLarge'
  | 'storageFailed';

export type LocalResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: LocalErrorCode };

export interface LocalCopiesApi
  extends Partial<import('./sync').LocalSyncApi>,
    Partial<import('./compare').LocalCompareApi> {
  choose(scope: LocalCopyScope): Promise<LocalResult<LocalCheckout | null>>;
  remember(id: string): Promise<LocalResult<LocalCopyEntry>>;
  forget(id: string): Promise<LocalResult<void>>;
  list(scope: LocalCopyScope): Promise<LocalResult<LocalCopyEntry[]>>;
  inspect(id: string): Promise<LocalResult<LocalCheckout>>;
  files(id: string): Promise<LocalResult<string[]>>;
  readFile(id: string, path: string): Promise<LocalResult<LocalFileResult>>;
  changes(
    id: string,
  ): Promise<LocalResult<{ checkout: LocalCheckout; changes: LocalChange[] }>>;
  diff(
    id: string,
    change: LocalChange,
    checkout: LocalCheckout,
  ): Promise<LocalResult<LocalFileResult>>;
}
