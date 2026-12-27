import { computed } from '@xmob/core';
import type {
  GitLabMergeRequestDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab';
import { getIssueLabels } from '@/shared/api/gitlab/endpoints/issues/issues';
import { createGitlabApiQuery } from '@/shared/api/gitlab/queries/core/create-query';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import {
  createMrListApprovalSummariesQuery,
  createMrListDiscussionSummariesQuery,
} from '@/shared/api/gitlab/queries/merge-requests/review/summaries';
import { VM } from '@/shared/lib/view-models/vm';

interface MrListPagePayload {
  projectId: number | null;
  project: GitLabProjectDC | null;
  mergeRequests: GitLabMergeRequestDC[];
  selectedMergeRequestIid: number | null;
  onSelect: (mergeRequest: GitLabMergeRequestDC) => void;
}

export class MrListPageVM extends VM<MrListPagePayload> {
  private readonly labelCatalog = createGitlabApiQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => {
      const { projectId, mergeRequests } = this.payload;
      return projectId && mergeRequests.some((mr) => mr.labels?.length)
        ? { projectId }
        : null;
    },
    queryKey: ({ connection, projectId }) => [
      'project-labels',
      ...gitlabConnectionKey(connection),
      projectId,
    ],
    queryFn: ({ connection, projectId, signal }) =>
      getIssueLabels(connection, projectId, signal),
    queryOptions: { staleTime: 60_000 },
  });

  @computed private get labelsByName() {
    return new Map(this.labelCatalog.data?.map((label) => [label.name, label]));
  }

  labelsFor(mr: GitLabMergeRequestDC) {
    return mr.labels?.map((name) => this.labelsByName.get(name) ?? { name });
  }

  readonly approvals = createMrListApprovalSummariesQuery(
    this.globals,
    this.unmountSignal,
    () => this.summaryTarget,
  );
  readonly discussions = createMrListDiscussionSummariesQuery(
    this.globals,
    this.unmountSignal,
    () => this.summaryTarget,
  );

  private get summaryTarget() {
    const { project, mergeRequests } = this.payload;
    return project && mergeRequests.length
      ? { project, iids: mergeRequests.map((mr) => mr.iid) }
      : null;
  }
}
