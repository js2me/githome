import {
  buildGitlabPath,
  fetchGitlabJson,
  gitlabDelete,
  gitlabFetch,
  gitlabPost,
} from '@/shared/api/gitlab/client';
import type { GitLabCommitDC } from '@/shared/api/gitlab/data-contracts';
import { checkBranch } from '@/shared/api/gitlab/endpoints/protection/rules';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { parseFetchPageResult } from '@/shared/lib/query/create-infinite-fetch-query';
import type { RepositoryBranch } from '@/shared/lib/repository-files/contracts';
import { compareFiles } from './comparison/compare';
import { type CommitFilters, historyQuery } from './history/filters';

export interface Attribution {
  commit: GitLabCommitDC;
  lines: string[];
}
export interface Snapshot {
  content: string;
  commit_id?: string;
  last_commit_id: string;
  execute_filemode?: boolean;
}
export type FileEdit =
  | {
      action: 'create';
      file_path: string;
      content: string;
      encoding?: 'base64';
    }
  | {
      action: 'update';
      file_path: string;
      content: string;
      encoding?: 'base64';
      last_commit_id: string;
    }
  | {
      action: 'move';
      previous_path: string;
      file_path: string;
      last_commit_id: string;
    }
  | { action: 'delete'; file_path: string; last_commit_id: string }
  | {
      action: 'chmod';
      file_path: string;
      last_commit_id: string;
      execute_filemode: boolean;
    };

export function canDelete(
  branch: RepositoryBranch,
  defaultBranch: string | null,
) {
  return (
    !branch.default &&
    !branch.protected &&
    branch.can_push !== false &&
    branch.name !== defaultBranch &&
    branch.name !== '.' &&
    branch.name !== '..' &&
    !!branch.name
  );
}

export class RemoteRepository {
  readonly path: string;
  constructor(
    readonly connection: GitLabConnection,
    readonly projectId: number,
    readonly signal: AbortSignal,
  ) {
    this.path = `/projects/${projectId}/repository`;
  }
  createBranch(branch: string, ref: string) {
    return gitlabPost<RepositoryBranch>(
      this.connection,
      `${this.path}/branches`,
      { branch, ref },
      this.signal,
    );
  }
  async deleteBranch(
    branch: RepositoryBranch,
    defaultBranch: string | null,
    requireMerged = false,
  ) {
    if (!canDelete(branch, defaultBranch)) throw new Error(branch.name);
    const current = await checkBranch(this, branch.name, this.signal);
    if (
      current.name !== branch.name ||
      (requireMerged &&
        (current.merged !== true ||
          current.protected !== false ||
          current.default !== false)) ||
      !canDelete(current, defaultBranch) ||
      !branch.commit?.id ||
      branch.commit.id !== current.commit?.id
    )
      throw new LocalizedError('protection.changed');
    this.signal.throwIfAborted();
    return gitlabDelete(
      this.connection,
      `${this.path}/branches/${encodeURIComponent(branch.name)}`,
      this.signal,
    );
  }
  compare(from: string, to: string, straight: boolean) {
    return compareFiles(
      this.connection,
      this.projectId,
      from,
      to,
      straight,
      this.signal,
    );
  }
  filePath(path: string) {
    return `${this.path}/files/${encodeURIComponent(path)}`;
  }
  snapshot(path: string, ref: string) {
    return fetchGitlabJson<Snapshot>(this.connection, this.filePath(path), {
      query: { ref },
      signal: this.signal,
      cache: 'no-store',
    });
  }
  blame(path: string, ref: string) {
    return fetchGitlabJson<Attribution[]>(
      this.connection,
      `${this.filePath(path)}/blame`,
      { query: { ref }, signal: this.signal, cache: 'no-store' },
    );
  }
  async download(path: string | null, ref: string) {
    const url = path
      ? buildGitlabPath(`${this.filePath(path)}/raw`, { ref, lfs: true })
      : buildGitlabPath(`${this.path}/archive.zip`, { sha: ref });
    const response = await gitlabFetch(this.connection, url, this.signal, {
      cache: 'no-store',
    });
    return response.blob();
  }
  async history(filter: CommitFilters, page: number) {
    const response = await gitlabFetch(
      this.connection,
      buildGitlabPath(`${this.path}/commits`, {
        ...historyQuery(filter),
        page,
        per_page: 30,
      }),
      this.signal,
      { cache: 'no-store' },
    );
    return parseFetchPageResult<GitLabCommitDC>(response, page, 30);
  }
  commit(
    branch: string,
    message: string,
    actions: FileEdit[],
    startBranch?: string,
  ) {
    return gitlabPost<GitLabCommitDC>(
      this.connection,
      `${this.path}/commits`,
      { branch, commit_message: message, actions, start_branch: startBranch },
      this.signal,
    );
  }
}
