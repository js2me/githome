import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { requestPermissions } from '@/features/manage-merge-request/model/composer/permissions';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  applySuggestions,
  SuggestionError,
} from '@/shared/api/gitlab/endpoints/merge-requests/suggestions/apply';
import { invalidateMergeRequestLists } from '@/shared/api/gitlab/queries/merge-requests/cache';
import { refreshRepository } from '@/shared/api/gitlab/queries/repository';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { MergeRequestDetailVM } from '../merge-request-detail';
import { SuggestionSelection } from './selection';

export class SuggestionDialogVM extends WorkspaceVM<{}, MergeRequestDetailVM> {
  private readonly detail = this.parentViewModel;
  private readonly info = this.detail.parentViewModel.mrInfo;
  private readonly source = this.detail.suggestions;
  @observableRef accessor selection = new SuggestionSelection(
    this.source.snapshot!,
    this.source.openedFor,
  );
  @observableRef accessor prompt: (() => void) | undefined;
  @observable accessor message = '';
  @observable accessor saving = false;
  @observable accessor loading = false;
  @observable accessor committed = false;
  @observable accessor failure: MessageKey | undefined;

  get request() {
    return this.selection.snapshot.request;
  }

  get destination() {
    const { projectId, projectPath } = this.detail.markdownScope;
    const id = this.request.source_project_id;
    if (!id) return t('suggestions.noSource');
    return id === projectId && projectPath
      ? projectPath
      : t('suggestions.project', { id });
  }

  get busy() {
    return this.saving || this.loading;
  }

  @computed get problem(): MessageKey | undefined {
    if (this.committed) return undefined;
    if (this.source.uncertain) return 'suggestions.uncertain';
    if (this.failure) return this.failure;
    if (this.source.snapshot?.revision !== this.selection.snapshot.revision)
      return 'suggestions.changed';
    if (this.request.state !== 'opened') return 'suggestions.closed';
    if (!isOnline()) return 'connection.offline';
    if (
      this.detail.localChanges.active ||
      this.detail.commits.selectedId ||
      this.info.gitDiff.requiresLatestVersion ||
      this.info.gitDiff.showingPreviousDiff
    )
      return 'suggestions.latest';
    if (
      !this.info.canReviewCurrentHead ||
      this.info.mergeRequestDiscussionsQuery.error
    )
      return 'suggestions.checkFailed';
    if (
      !requestPermissions(
        this.detail.parentViewModel.project ?? undefined,
        this.request,
        this.info.currentUserId,
        this.detail.metadata.metadata.data,
      ).pushSource
    )
      return 'suggestions.forbidden';
    if (this.selection.overlap) return 'suggestions.overlap';
    return undefined;
  }

  get locked() {
    return (
      this.busy ||
      this.committed ||
      !!this.prompt ||
      (!!this.problem && this.problem !== 'suggestions.overlap') ||
      !!this.info.actionInProgress ||
      this.info.draftReview.saving ||
      this.detail.merge.isMerging
    );
  }

  get canApply() {
    return !this.locked && !this.problem && this.selection.changes.length > 0;
  }

  @actionBound setMessage(value: string) {
    if (!this.busy && !this.committed) this.message = value;
  }

  @actionBound discard(leave: () => void) {
    if (!this.prompt && !this.busy) this.prompt = leave;
  }

  @actionBound cancelDiscard() {
    this.prompt = undefined;
  }
  @actionBound confirmDiscard() {
    const leave = this.prompt;
    this.prompt = undefined;
    leave?.();
  }

  @actionBound close() {
    if (this.busy || this.prompt) return;
    if (this.message) this.discard(this.source.close);
    else this.source.close();
  }

  private async refresh() {
    await Promise.all([
      this.info.refreshMetadata(),
      this.info.gitDiff.invalidate(),
      this.detail.commits.query.invalidate(),
    ]);
    return (
      !this.unmountSignal.aborted &&
      !!this.source.snapshot &&
      this.source.snapshot.identity === this.selection.snapshot.identity &&
      this.info.canReviewCurrentHead &&
      !this.info.mergeRequestDiscussionsQuery.error
    );
  }

  @actionBound async reload() {
    if (this.busy || this.prompt || !isOnline()) return;
    this.loading = true;
    const refreshed = await this.refresh().catch(() => false);
    if (this.unmountSignal.aborted) return;
    runInAction(() => {
      this.loading = false;
      if (!refreshed || !this.source.snapshot) {
        this.failure = 'suggestions.checkFailed';
        return;
      }
      // A refresh is a new review. Never carry a selection over to different
      // text, even if GitLab reused the same IDs.
      this.selection = new SuggestionSelection(this.source.snapshot);
      this.source.uncertain = false;
      this.failure = undefined;
      this.committed = false;
    });
  }

  @actionBound async apply() {
    const { projectId, connection } = this.detail.markdownScope;
    if (!this.canApply || !connection || !projectId) return;
    const signal = this.unmountSignal;
    const { request } = this;
    this.saving = true;
    try {
      await applySuggestions(
        connection,
        projectId,
        request,
        this.selection.changes,
        this.message,
        signal,
      );
      if (signal.aborted) return;
      runInAction(() => {
        this.committed = true;
        this.message = '';
      });
    } catch (error) {
      if (signal.aborted) return;
      runInAction(() => {
        this.source.uncertain =
          !(error instanceof SuggestionError) || error.uncertain;
        this.failure =
          error instanceof SuggestionError
            ? error.key
            : 'suggestions.uncertain';
      });
    } finally {
      if (!signal.aborted) {
        if (this.committed || this.source.uncertain) {
          invalidateMergeRequestLists(connection, projectId);
          if (request.source_project_id)
            refreshRepository(connection, request.source_project_id);
          // Do not treat a failed re-read as a failed write and offer to retry it.
          void this.refresh().catch(() => undefined);
        }
        runInAction(() => {
          this.saving = false;
        });
      }
    }
  }
}
