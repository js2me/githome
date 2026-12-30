import type { LocalCheckout, LocalFileResult, LocalResult } from './types';

export const localComparePageSize = 30;
export type LocalCompareTarget =
  | { kind: 'upstream'; sha: string }
  | { kind: 'branch'; name: string; sha: string };

export interface LocalCompareRequest {
  expected: LocalCheckout;
  target: LocalCompareTarget;
  reverse: boolean;
  straight: boolean;
  page: number;
  commit?: string;
}
export interface LocalCompareFile {
  path: string;
  oldPath?: string;
  status: 'added' | 'deleted' | 'modified' | 'renamed';
  a_mode: string;
  b_mode: string;
}
export interface LocalCompareCommit {
  sha: string;
  subject: string;
  author: string;
  date: string;
}
export interface LocalCompareResult {
  from: string;
  to: string;
  base: string | null;
  head: string;
  total: number;
  commits: LocalCompareCommit[];
  files: LocalCompareFile[];
}
export interface LocalCompareApi {
  compare(
    id: string,
    request: LocalCompareRequest,
  ): Promise<LocalResult<LocalCompareResult>>;
  compareFile(
    id: string,
    request: LocalCompareRequest,
    file: LocalCompareFile,
  ): Promise<LocalResult<LocalFileResult>>;
}
