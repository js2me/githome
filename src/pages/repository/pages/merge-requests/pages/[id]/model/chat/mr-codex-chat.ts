import { computed, reaction } from '@xmob/core';
import { updateMergeRequestDetailCache } from '@/shared/api/gitlab/queries/merge-requests/cache';
import { loadLatestGitlabAiReview } from '@/shared/lib/ai/latest/gitlab';
import { codexEnabledKey } from '@/shared/lib/ai/preferences';
import { createAiReviewContext } from '@/shared/lib/ai/review-context';
import { aiReviewScope } from '@/shared/ui/git-diff/ai/model/context';
import type { MergeRequestDetailVM } from '../merge-request-detail';

export class MrCodexChat {
  constructor(private readonly model: MergeRequestDetailVM) {}

  @computed private get target() {
    const { project, mrInfo } = this.model.parentViewModel;
    const mr = mrInfo.mergeRequestDetail;
    const { connection } = this.model.markdownScope;
    if (!project || !mr || !connection) return undefined;
    const context = createAiReviewContext({
      connection,
      repository: project.path_with_namespace,
      projectId: project.id,
      number: mr.iid,
      revision: mr.diff_refs?.head_sha ?? mr.sha,
      baseRevision: mr.diff_refs?.base_sha || mr.diff_refs?.start_sha,
      reviewUrl: mr.web_url,
      title: mr.title,
      description: mr.description,
    });
    return context ? { connection, project, iid: mr.iid, context } : undefined;
  }

  get availability() {
    if (!window.githomeAi) return 'ai.chatDesktopOnly';
    if (!codexEnabledKey.value) return 'ai.chatEnableCodex';
    if (!this.target) return 'review.fileVersionIsUnavailable';
    return null;
  }

  get thread() {
    if (this.availability || !this.target) return undefined;
    return this.model.reviewSession.chatThread(
      aiReviewScope(this.target.context),
    );
  }

  start(signal: AbortSignal) {
    // The subscription belongs to the page, but the thread belongs to the tab.
    reaction(
      () => (codexEnabledKey.value ? this.target : null),
      (target) => {
        const api = window.githomeAi;
        if (!api || target === null) this.model.reviewSession.disposeChat();
        else if (target)
          this.model.reviewSession.attachChat(api, target.context);
      },
      { fireImmediately: true, signal },
    );
  }

  readonly submit = async () => {
    const { target } = this;
    if (!target || this.availability) return;
    const { connection, project, iid, context } = target;
    const shouldRefresh = await this.model.reviewSession.submitChat(
      aiReviewScope(context),
      (signal) => loadLatestGitlabAiReview(connection, project, iid, signal),
    );
    if (shouldRefresh)
      updateMergeRequestDetailCache(connection, project.id, iid, {}, true);
  };
}
