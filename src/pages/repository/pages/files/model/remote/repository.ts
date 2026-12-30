import {
  buildGitlabPath,
  fetchGitlabJson,
  gitlabDelete,
  gitlabFetch,
  gitlabPost,
} from '@/shared/api/gitlab/client';
import type {
  GitLabCommitDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import {
  checkBranch,
  createRule,
  deleteRule,
  listRules,
} from '@/shared/api/gitlab/endpoints/protection/rules';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { parseFetchPageResult } from '@/shared/lib/query/create-infinite-fetch-query';
import type { RepositoryBranch } from '@/shared/lib/repository-files/contracts';
import { compareFiles } from './comparison/compare';

export interface Attribution {
  commit: GitLabCommitDC;
  lines: string[];
}
export interface Snapshot {
  content: string;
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

export function repositoryAccess(
  project: Pick<
    GitLabProjectDC,
    | 'permissions'
    | 'archived'
    | 'marked_for_deletion_on'
    | 'marked_for_deletion_at'
    | 'repository_access_level'
  >,
  branches: readonly RepositoryBranch[],
) {
  if (
    project.archived ||
    project.marked_for_deletion_on ||
    project.marked_for_deletion_at ||
    project.repository_access_level === 'disabled'
  )
    return { write: false, protect: false };
  const grants = [
    project.permissions?.project_access,
    project.permissions?.group_access,
  ];
  const levels = grants.flatMap((grant) =>
    typeof grant?.access_level === 'number' ? [grant.access_level] : [],
  );
  // Custom grants can extend the base level. Leave unknown rights to GitLab.
  const unknown =
    !levels.length || grants.some((grant) => grant?.member_role_id);
  return {
    write:
      unknown ||
      Math.max(...levels) >= 30 ||
      branches.some((branch) => branch.can_push === true),
    protect: unknown || Math.max(...levels) >= 40,
  };
}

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
  async deleteBranch(branch: RepositoryBranch, defaultBranch: string | null) {
    if (!canDelete(branch, defaultBranch)) throw new Error(branch.name);
    const current = await checkBranch(this, branch.name, this.signal);
    if (
      current.name !== branch.name ||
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
  async setProtection(name: string, protect: boolean) {
    if (!name || name.includes('*') || name === '.' || name === '..')
      throw new LocalizedError('protection.changed');
    if (protect) {
      const current = await checkBranch(this, name, this.signal);
      if (current.name !== name) throw new LocalizedError('protection.changed');
      await createRule(
        this,
        {
          name,
          push_access_level: 40,
          merge_access_level: 40,
          allow_force_push: false,
        },
        this.signal,
      );
    } else {
      const exact = (await listRules(this, this.signal)).find(
        (rule) => rule.name === name,
      );
      if (!exact || exact.inherited)
        throw new LocalizedError('files.noExactRule');
      await deleteRule(this, name, this.signal);
    }
  }
  deleteMerged() {
    return gitlabDelete(
      this.connection,
      `${this.path}/merged_branches`,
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
  async history(path: string, ref: string, page: number) {
    const response = await gitlabFetch(
      this.connection,
      buildGitlabPath(`${this.path}/commits`, {
        path,
        ref_name: ref,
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
