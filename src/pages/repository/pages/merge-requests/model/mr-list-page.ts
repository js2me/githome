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
import { parseMergeRequestLocation } from '@/shared/lib/gitlab/links/merge-request';
import { matchGitlabProject } from '@/shared/lib/gitlab/links/project';
import { t } from '@/shared/lib/i18n';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { VM } from '@/shared/lib/view-models/vm';

interface MrListPagePayload {
  projectId: number | null;
  project: GitLabProjectDC | null;
  mergeRequests: GitLabMergeRequestDC[];
  selectedMergeRequestIid: number | null;
  onSelect: (mergeRequest: GitLabMergeRequestDC) => void;
}

export class MrListPageVM extends VM<MrListPagePayload> {
  numberFor(mr: GitLabMergeRequestDC & { references?: { full?: string } }) {
    const iid = `!${mr.iid}`;
    if (this.payload.projectId) return iid;
    const full = mr.references?.full;
    if (typeof full === 'string' && full.endsWith(iid) && full.includes('/'))
      return full;
    const connection = this.globals.stores.settings.activeConnection;
    const location = mr.web_url && parseMergeRequestLocation(mr.web_url);
    if (connection && location && location.iid === mr.iid) {
      const project = matchGitlabProject(location, connection.gitlabUrl);
      if (project) return project.projectPath + iid;
    }
    return mr.project_id
      ? `${t('mrExtra.projectNumber', { id: mr.project_id })} · ${iid}`
      : iid;
  }

  hrefFor(mr: GitLabMergeRequestDC) {
    const id = this.payload.projectId ?? mr.project_id;
    if (!id || !Number.isSafeInteger(id) || id < 1) return;
    const href = `/repository/${id}/merge-requests/${mr.iid}`;
    const account = this.globals.stores.settings.activeId;
    return account && !this.payload.projectId
      ? `${href}?${new URLSearchParams(accountQuery(account))}`
      : href;
  }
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
