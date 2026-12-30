import { actionBound, computed, observable } from '@xmob/core';
import { PatchDownload } from '@/features/download-patch/model/download';
import { isResourceId } from '@/features/workspace-navigation/model/links/project-resource';
import type {
  GitLabCommitDC,
  GitLabMergeRequestDC,
} from '@/shared/api/gitlab/data-contracts';
import {
  type CommitTarget,
  commitTargetKey,
} from '@/shared/api/gitlab/endpoints/repository/commits/apply';
import { revisionFiles } from '@/shared/api/gitlab/endpoints/repository/compare/revisions';
import {
  createGitlabQuery,
  createInfiniteGitlabQuery,
} from '@/shared/api/gitlab/queries/core/create-query';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { gitlabCommitFilesHref } from '@/shared/lib/navigation/links/commit-files';
import type { ProjectResourcePageVM } from '../vm';

export interface CommitDetails extends GitLabCommitDC {
  committer_name?: string;
  committer_email?: string;
  authored_date?: string;
  stats?: { additions: number; deletions: number };
  last_pipeline?: {
    id: number;
    project_id?: number;
    web_url?: string;
    status: string;
  } | null;
}
interface Signature {
  signature_type: string;
  verification_status: string;
  key?: { title: string };
  gpg_key_primary_keyid?: string;
  gpg_key_user_email?: string;
  x509_certificate?: { subject: string };
}
interface CommitRef {
  name: string;
  type: 'branch' | 'tag';
}
export class CommitInfo {
  readonly signature;
  readonly requests;
  readonly refs;
  readonly downloads;
  @observable private accessor refsTarget: string | undefined;
  constructor(private readonly page: ProjectResourcePageVM) {
    this.downloads = new PatchDownload(() => {
      const target = this.target;
      const projectPath = page.project?.path_with_namespace;
      if (!target || !projectPath) return;
      return {
        connection: target.connection,
        projectPath,
        target: { kind: 'commit', sha: target.sha },
      };
    }, page.unmountSignal);
    const options = {
      globals: page.globals,
      abortSignal: page.unmountSignal,
      queryOptions: { retry: false },
    };
    this.signature = createGitlabQuery<Signature | null>({
      ...options,
      params: () =>
        !!this.path && { path: `${this.path}/signature`, notFoundAsNull: true },
    });
    this.requests = createInfiniteGitlabQuery<GitLabMergeRequestDC>({
      ...options,
      params: () =>
        this.requestLinks &&
        !!this.path && {
          path: `${this.path}/merge_requests`,
          query: { per_page: 20 },
        },
    });
    this.refs = createInfiniteGitlabQuery<CommitRef>({
      ...options,
      params: () =>
        this.showRefs &&
        !!this.path && {
          path: `${this.path}/refs`,
          query: { type: 'all', per_page: 30 },
        },
    });
  }
  get showRefs() {
    return !!this.target && this.refsTarget === commitTargetKey(this.target);
  }
  @actionBound toggleRefs() {
    this.refsTarget =
      !this.showRefs && this.target ? commitTargetKey(this.target) : undefined;
  }
  @computed get references() {
    const entries = this.refs.data?.pages.flatMap((page) => page.items) ?? [];
    return [
      ...new Map(
        entries.map((entry) => [
          JSON.stringify([entry.type, entry.name]),
          entry,
        ]),
      ).values(),
    ];
  }
  refHref(ref: CommitRef) {
    if (ref.type === 'branch') return this.page.links?.branch(ref.name);
    const target = this.target;
    if (target && ref.type === 'tag' && ref.name)
      return this.page.globals.routes.versions.createUrl(
        { projectId: String(target.projectId) },
        { ...accountQuery(target.connection.id), tag: ref.name },
        { mergeQuery: false },
      );
  }
  get requestLinks() {
    const project = this.page.project;
    return (
      project?.merge_requests_enabled !== false &&
      project?.merge_requests_access_level !== 'disabled'
    );
  }
  @computed get target(): CommitTarget | undefined {
    const { connection, projectId, commit, target } = this.page;
    if (
      target?.resource !== 'commit' ||
      !connection ||
      !projectId ||
      !commit?.id ||
      !isFullCommitSha(commit.id) ||
      !commit.id.toLowerCase().startsWith(target.value.toLowerCase())
    )
      return undefined;
    return { connection: { ...connection }, projectId, sha: commit.id };
  }
  private get path() {
    const target = this.target;
    return (
      target && `/projects/${target.projectId}/repository/commits/${target.sha}`
    );
  }
  get parents() {
    return this.page.commit?.parent_ids?.filter(isFullCommitSha) ?? [];
  }
  @computed get revisions() {
    const target = this.target;
    if (target)
      return revisionFiles(
        target.connection,
        target.projectId,
        this.page.unmountSignal,
        this.parents[0],
        target.sha,
      );
    return undefined;
  }
  @computed get related() {
    const requests =
      this.requests.data?.pages.flatMap((page) => page.items) ?? [];
    return [...new Map(requests.map((mr) => [mr.id, mr])).values()];
  }
  requestHref(mr: GitLabMergeRequestDC) {
    const { connection, projectId } = this.page;
    const project = mr.project_id ?? projectId;
    if (
      !connection ||
      !project ||
      !isResourceId(project) ||
      !isResourceId(mr.iid)
    )
      return;
    return this.page.globals.routes.mergeRequest.createUrl(
      { projectId: project, mergeRequestIid: String(mr.iid) },
      accountQuery(connection.id),
      { mergeQuery: false },
    );
  }
  fileHref(file?: string, deleted = false) {
    const { connection, projectId, commit } = this.page;
    return gitlabCommitFilesHref(
      projectId,
      connection?.id,
      deleted ? this.parents[0] : commit?.id,
      file,
    );
  }
}
