import type { QueryKey } from '@tanstack/query-core';

export interface RepositoryCommit {
  id: string;
  short_id: string;
  title: string;
  author_name: string;
  committed_date: string;
}

export interface RepositoryEntry {
  name: string;
  type: 'tree' | 'blob';
  path: string;
}

export interface RepositoryPathMatch {
  path: string;
  basename?: string;
}

export interface RepositoryContentMatch extends RepositoryPathMatch {
  data: string;
  startline?: number;
}

export interface RepositoryBranch {
  name: string;
  default?: boolean;
  merged?: boolean;
  protected?: boolean;
  can_push?: boolean;
  commit?: RepositoryCommit;
}

export interface RepositoryFilesSource {
  key: QueryKey;
  loadDefaultBranch?(signal: AbortSignal): Promise<string>;
  contentSearchUsesDefaultBranch?: boolean;
  loadBranches(signal: AbortSignal): Promise<RepositoryBranch[]>;
  loadCommits(
    ref: string,
    cursor: string | undefined,
    signal: AbortSignal,
  ): Promise<{
    items: RepositoryCommit[];
    nextCursor?: string;
  }>;
  loadFolder(
    ref: string,
    path: string,
    signal: AbortSignal,
  ): Promise<RepositoryEntry[]>;
  loadFile(
    ref: string,
    path: string,
    signal: AbortSignal,
  ): Promise<{
    content?: string;
    blob?: Blob;
    commitId?: string;
  }>;
  searchPaths(
    ref: string,
    query: string,
    signal: AbortSignal,
  ): Promise<RepositoryPathMatch[]>;
  searchContents(
    ref: string,
    query: string,
    signal: AbortSignal,
  ): Promise<RepositoryContentMatch[]>;
}

export type GetRepositoryFilesSource = () => RepositoryFilesSource | null;
