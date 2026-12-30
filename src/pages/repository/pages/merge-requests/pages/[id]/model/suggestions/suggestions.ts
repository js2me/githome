import { hashKey } from '@tanstack/query-core';
import { actionBound, computed, observable } from '@xmob/core';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import {
  collectSuggestions,
  type SuggestedChange,
} from '@/shared/api/gitlab/endpoints/merge-requests/suggestions/list';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import type { MergeRequestDetailVM } from '../merge-request-detail';

export interface SuggestionSnapshot {
  identity: string;
  revision: string;
  request: GitLabMergeRequestDC;
  items: readonly SuggestedChange[];
}

export class MergeRequestSuggestions {
  @observable accessor openedFor: number | null | undefined;
  @observable accessor uncertain = false;

  constructor(private readonly detail: MergeRequestDetailVM) {}

  @computed get items() {
    return collectSuggestions(this.detail.activityDiscussions);
  }

  @computed get pendingCount() {
    return this.items.filter((item) => !item.applied).length;
  }

  @computed private get byNote() {
    const grouped = new Map<number, SuggestedChange[]>();
    for (const item of this.items) {
      const list = grouped.get(item.noteId) ?? [];
      list.push(item);
      grouped.set(item.noteId, list);
    }
    return grouped;
  }

  @computed get snapshot(): SuggestionSnapshot | undefined {
    const { connection, projectId } = this.detail.markdownScope;
    const page = this.detail.parentViewModel;
    const request = page.mrInfo.mergeRequestDetail;
    if (
      !connection ||
      !projectId ||
      !request ||
      page.projectId !== projectId ||
      request.iid !== page.mergeRequestIid ||
      (request.project_id != null && request.project_id !== projectId)
    )
      return undefined;
    const identity = hashKey([
      ...gitlabConnectionKey(connection),
      projectId,
      request.id,
      request.iid,
    ]);
    const revision = hashKey([
      identity,
      request.state,
      request.source_project_id,
      request.source_branch,
      request.target_branch,
      request.sha,
      request.diff_refs,
      this.items,
    ]);
    return { identity, revision, request, items: this.items };
  }

  readonly noteAction = (noteId: number) => {
    const items = this.byNote.get(noteId);
    if (!items?.length) return;
    return {
      count: items.length,
      applied: items.every((item) => item.applied),
      open: () => this.open(noteId),
    };
  };

  @actionBound open(noteId?: number) {
    const info = this.detail.parentViewModel.mrInfo;
    if (
      !this.items.length ||
      !this.snapshot ||
      this.openedFor !== undefined ||
      info.actionInProgress ||
      info.draftReview.saving ||
      this.detail.merge.isMerging
    )
      return;
    this.openedFor = noteId ?? null;
  }

  @actionBound close() {
    this.openedFor = undefined;
  }
}
