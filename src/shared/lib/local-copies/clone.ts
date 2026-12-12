import type { LocalCopyEntry, LocalCopyScope, LocalResult } from './types';

export interface LocalCloneRequest extends LocalCopyScope {
  gitlabUrl: string;
  token: string;
  projectPath: string;
  mergeRequest?: { iid: number; branch: string };
}

export interface LocalCloningApi {
  getDirectory(): Promise<LocalResult<string | null>>;
  chooseDirectory(): Promise<LocalResult<string | null>>;
  clone(
    request: LocalCloneRequest,
  ): Promise<LocalResult<LocalCopyEntry | null>>;
}
