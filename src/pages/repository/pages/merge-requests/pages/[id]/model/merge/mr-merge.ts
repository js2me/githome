import {
  actionBound,
  compareShallow,
  computed,
  observable,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import { createRef } from 'yummies/mobx';
import { gitlabApi } from '@/shared/api/gitlab';
import { getFailedMergeChecks } from '@/shared/api/gitlab/endpoints/merge-requests/lifecycle/merge-checks';
import type { GitLabMergeOptions } from '@/shared/api/gitlab/endpoints/merge-requests/lifecycle/merge-options';
import type { MessageKey } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { MrInfoModel } from '../mr-info';
import { mergeActionTone } from './action-tone';
import { mergeMode } from './strategy';

export const mergingLabels = [
  'review.mergingAction',
  'review.mergeConjuring',
  'review.mergeJuggling',
  'review.mergeSplicing',
  'review.mergeSoldering',
  'review.mergeStitching',
] as const satisfies readonly MessageKey[];

const mergeStateFreshMs = 10_000;

type MergeDraft = {
  scope: string;
  head: string;
  approve?: boolean;
  cancelPipelineId?: string;
  squash?: boolean;
  removeSourceBranch?: boolean;
  commitMessage?: string;
  squashMessage?: string;
};

function removeBranchDefault(options: GitLabMergeOptions) {
  return Boolean(
    options.shouldRemoveSourceBranch || options.forceRemoveSourceBranch,
  );
}

export class MrMerge {
  readonly dialog = createRef<HTMLDialogElement>();
  @observableRef accessor options: GitLabMergeOptions | null = null;
  @observable accessor isLoading = false;
  @observable accessor commitsExpanded = false;
  @observable accessor approve = false;
  @observable accessor cancelPipeline = false;
  @observable accessor squash = false;
  @observable accessor removeSourceBranch = false;
  @observable accessor commitMessage = '';
  @observable accessor squashMessage = '';
  @observable private accessor immediateMerge = false;
  @observable private accessor mergingLabelIndex = 0;
  @observable private accessor outcome: 'sent' | 'cancelled' | null = null;
  @observableRef private accessor loadError: Error | null = null;
  @observableRef private accessor failedChecksResult: {
    scope: string;
    identifiers: readonly string[];
    fetchedAt: number;
  } | null = null;
  private checksRequest?: AbortController;
  private optionsRequest?: AbortController;
  private preparedOptions?: {
    expiresAt: number;
    promise: Promise<GitLabMergeOptions>;
  };
  private savedDraft?: MergeDraft;
  @observable private accessor scope = '';

  constructor(
    private readonly info: MrInfoModel,
    private readonly signal: AbortSignal,
  ) {
    reaction(
      () =>
        [this.currentScope, this.info.mergeRequestDetail, isOnline()] as const,
      () => {
        this.preparedOptions = undefined;
        this.checksRequest?.abort();
        this.checksRequest = undefined;
        const state = this.info.mergeRequestDetail?.state;
        if (
          this.scope !== this.currentScope ||
          (state !== 'opened' && state !== 'locked')
        )
          this.immediateMerge = false;
        if (
          this.failedChecksResult?.scope !== this.currentScope ||
          state !== 'opened'
        )
          this.failedChecksResult = null;
        void this.refreshChecks();
      },
      { fireImmediately: true, equals: compareShallow, signal },
    );
    let labelTimer: ReturnType<typeof setInterval> | undefined;
    reaction(
      () => this.isMerging,
      (isMerging) => {
        clearInterval(labelTimer);
        this.mergingLabelIndex = 0;
        if (isMerging) {
          labelTimer = setInterval(this.rotateMergingLabel, 1200);
        }
      },
      { fireImmediately: true, signal },
    );
    signal.addEventListener(
      'abort',
      () => {
        clearInterval(labelTimer);
        this.optionsRequest?.abort();
        this.checksRequest?.abort();
      },
      { once: true },
    );
  }

  private get currentScope() {
    const context = this.info.mergeContext;
    if (!context) return '';
    const { connection, project, mergeRequestIid } = context;
    return JSON.stringify([
      connection.id,
      connection.gitlabUrl,
      connection.credentialsRevision,
      project.id,
      mergeRequestIid,
    ]);
  }

  @computed
  get busy() {
    return this.info.actionInProgress !== null;
  }

  @computed
  get result() {
    return this.scope === this.currentScope ? this.outcome : null;
  }

  @computed
  get isMerging() {
    const state = this.info.mergeRequestDetail?.state;
    // GitLab locks the MR while the merge worker is running.
    if (state === 'locked') return true;
    return (
      state === 'opened' &&
      this.immediateMerge &&
      this.scope === this.currentScope &&
      !this.scheduled &&
      (this.outcome !== 'sent' || !this.completionError)
    );
  }

  @computed
  get mergingLabel() {
    return mergingLabels[this.mergingLabelIndex];
  }

  @actionBound
  private rotateMergingLabel() {
    const next = Math.floor(Math.random() * (mergingLabels.length - 1));
    this.mergingLabelIndex = next < this.mergingLabelIndex ? next : next + 1;
  }

  @computed
  get completionError() {
    const mr = this.info.mergeRequestDetail;
    return this.immediateMerge &&
      this.result === 'sent' &&
      mr?.state === 'opened'
      ? (mr.merge_error ?? '')
      : '';
  }

  @computed
  get scheduled() {
    return this.info.mergeRequestDetail?.merge_when_pipeline_succeeds === true;
  }

  @computed
  get failedChecks(): readonly string[] {
    const result = this.failedChecksResult;
    return result && result.scope === this.currentScope
      ? result.identifiers
      : [];
  }

  @computed
  private get canMerge() {
    const mr = this.info.mergeRequestDetail;
    return Boolean(
      mr && !mr.draft && !mr.work_in_progress && mr.user?.can_merge !== false,
    );
  }

  @computed
  get canOpen() {
    return Boolean(
      this.info.mergeContext &&
        (this.scheduled || this.info.canReviewCurrentHead) &&
        this.info.mergeRequestDetail?.state === 'opened' &&
        !this.busy &&
        !this.isMerging &&
        (this.scheduled || this.canMerge || this.failedChecks.length),
    );
  }

  @computed
  get actionTone() {
    return mergeActionTone(this.info.mergeRequestDetail ?? {}, {
      canOpen: this.canOpen,
      failedChecks: this.failedChecks.length > 0,
      isMerging: this.isMerging,
      scheduled: this.scheduled,
    });
  }

  @computed
  get canOpenFromShortcut() {
    return (
      this.canOpen &&
      this.failedChecks.length === 0 &&
      this.actionTone !== 'blocked' &&
      (this.actionTone !== 'warning' ||
        this.info.mergeRequestDetail?.detailed_merge_status === 'mergeable')
    );
  }

  @computed
  get mode() {
    return this.canMerge && !this.info.gitDiff.requiresLatestVersion
      ? mergeMode(this.options)
      : null;
  }

  @computed
  get unavailableReason(): MessageKey | null {
    const { options } = this;
    if (!options || this.mode || options.autoMergeEnabled) return null;
    if (this.info.gitDiff.requiresLatestVersion)
      return 'review.latestVersionRequired';
    if (options.mergeOngoing) return 'review.merging';
    if (!options.userPermissions.canMerge)
      return 'review.mergePermissionRequired';
    return this.failedChecks.length ? null : 'review.mergeChecksNotPassed';
  }

  private async refreshChecks() {
    const context = this.info.mergeContext;
    if (
      !context ||
      !isOnline() ||
      this.checksRequest ||
      this.info.mergeRequestDetail?.state !== 'opened'
    )
      return;

    const request = new AbortController();
    const scope = this.currentScope;
    this.checksRequest = request;
    try {
      const identifiers = await getFailedMergeChecks(
        context.connection,
        context.project.path_with_namespace,
        context.mergeRequestIid,
        request.signal,
      );
      if (!request.signal.aborted && scope === this.currentScope)
        runInAction(() => {
          this.failedChecksResult = {
            scope,
            identifiers,
            fetchedAt: Date.now(),
          };
        });
    } catch {
      // Older GitLab instances may not expose mergeabilityChecks.
      // Keep merge options independent of this supplementary query.
    } finally {
      if (this.checksRequest === request) this.checksRequest = undefined;
    }
  }

  @computed
  get canApprove() {
    const approvals = this.info.mergeRequestApprovals;
    return Boolean(
      approvals?.current_user_can_approve && !approvals.current_user_approved,
    );
  }

  @computed
  get pipeline() {
    const pipeline = this.options?.headPipeline;
    const id = Number(pipeline?.id?.split('/').at(-1));
    return pipeline?.project?.fullPath &&
      Number.isSafeInteger(id) &&
      id > 0 &&
      pipeline.cancelable &&
      pipeline.userPermissions?.cancelPipeline
      ? { id, project: pipeline.project.fullPath }
      : null;
  }

  @computed
  get canEditSquashMessage() {
    return this.squash && (this.options?.commitCount ?? 0) > 1;
  }

  @computed
  get error() {
    return (
      this.loadError?.message ||
      this.info.mergeActionError ||
      this.info.mergeRequestDetail?.merge_error ||
      this.options?.mergeError ||
      ''
    );
  }

  private prepareOptions(context: NonNullable<MrInfoModel['mergeContext']>) {
    if (this.preparedOptions && Date.now() < this.preparedOptions.expiresAt)
      return this.preparedOptions.promise;

    const promise = gitlabApi.getMergeOptions(
      context.connection,
      context.project.path_with_namespace,
      context.mergeRequestIid,
      this.signal,
    );
    this.preparedOptions = {
      promise,
      expiresAt: Date.now() + mergeStateFreshMs,
    };
    void promise.catch(() => {
      if (this.preparedOptions?.promise === promise)
        this.preparedOptions = undefined;
    });
    return promise;
  }

  @actionBound
  preload() {
    const context = this.info.mergeContext;
    if (this.canOpen && context) void this.prepareOptions(context);
  }

  @actionBound
  async open() {
    if (!this.canOpen) return;
    this.dialog.current?.showModal();
    await this.load();
  }

  @actionBound
  async refresh() {
    if (this.busy) return;
    this.rememberDraft();
    this.preparedOptions = undefined;
    await this.load(true);
  }

  private async load(force = false) {
    const context = this.info.mergeContext;
    if (!context || this.busy) return;

    if (
      force ||
      !this.failedChecksResult ||
      Date.now() - this.failedChecksResult.fetchedAt >= mergeStateFreshMs
    )
      void this.refreshChecks();
    this.optionsRequest?.abort();
    const request = new AbortController();
    const draft = this.savedDraft;
    this.optionsRequest = request;
    this.scope = this.currentScope;
    this.options = null;
    this.outcome = null;
    this.immediateMerge = false;
    this.loadError = null;
    this.info.clearMergeActionError();
    this.isLoading = true;
    try {
      const options = await this.prepareOptions(context);
      if (request.signal.aborted || this.scope !== this.currentScope) return;
      runInAction(() => {
        this.savedDraft = undefined;
        // Only resume edits made against the same MR and source revision.
        const saved =
          draft?.scope === this.scope && draft.head === options.diffHeadSha
            ? draft
            : undefined;
        this.options = options;
        this.approve = saved?.approve ?? false;
        this.cancelPipeline = Boolean(
          saved?.cancelPipelineId &&
            saved.cancelPipelineId === options.headPipeline?.id,
        );
        this.squash =
          (options.squashReadOnly ? undefined : saved?.squash) ??
          options.squashOnMerge;
        this.removeSourceBranch =
          (options.userPermissions.removeSourceBranch
            ? saved?.removeSourceBranch
            : undefined) ?? removeBranchDefault(options);
        this.commitMessage =
          saved?.commitMessage ?? options.defaultMergeCommitMessage ?? '';
        this.squashMessage =
          saved?.squashMessage ?? options.defaultSquashCommitMessage ?? '';
      });
    } catch (error) {
      if (request.signal.aborted) return;
      runInAction(() => {
        this.loadError =
          error instanceof Error
            ? error
            : new LocalizedError('review.couldNotLoadMergeOptions');
      });
    } finally {
      if (request === this.optionsRequest)
        runInAction(() => {
          this.isLoading = false;
        });
    }
  }

  @actionBound
  close() {
    if (this.busy) return;
    this.savedDraft = undefined;
    this.dialog.current?.close();
  }

  @actionBound
  closeForCommitReview() {
    if (this.busy) return;
    this.rememberDraft();
    this.dialog.current?.close();
  }

  private rememberDraft() {
    const { options } = this;
    if (options?.diffHeadSha && this.scope === this.currentScope) {
      this.savedDraft = {
        scope: this.scope,
        head: options.diffHeadSha,
        approve: this.approve && this.canApprove,
        cancelPipelineId: this.cancelPipeline
          ? options.headPipeline?.id
          : undefined,
        squash: this.squash !== options.squashOnMerge ? this.squash : undefined,
        removeSourceBranch:
          this.removeSourceBranch !== removeBranchDefault(options)
            ? this.removeSourceBranch
            : undefined,
        commitMessage:
          this.commitMessage !== (options.defaultMergeCommitMessage ?? '')
            ? this.commitMessage
            : undefined,
        squashMessage:
          this.squashMessage !== (options.defaultSquashCommitMessage ?? '')
            ? this.squashMessage
            : undefined,
      };
    }
  }

  @actionBound
  onClosed() {
    this.optionsRequest?.abort();
    this.optionsRequest = undefined;
    this.isLoading = false;
    this.commitsExpanded = false;
  }

  @actionBound
  async confirm() {
    const { options, mode } = this;
    const scope = this.scope;
    if (!options || this.busy || scope !== this.currentScope) return;
    this.preparedOptions = undefined;
    if (options.autoMergeEnabled) {
      if (await this.info.cancelMerge()) this.complete(scope, 'cancelled');
      return;
    }
    if (!mode || !options.diffHeadSha) return;
    const squash = options.squashReadOnly ? options.squashOnMerge : this.squash;
    const approve = this.approve && this.canApprove;
    const pipeline = this.cancelPipeline ? this.pipeline : null;
    const sha = options.diffHeadSha;
    const request = this.info.merge(
      {
        sha,
        strategy: mode === 'immediate' ? undefined : mode,
        squash,
        shouldRemoveSourceBranch: options.userPermissions.removeSourceBranch
          ? this.removeSourceBranch
          : undefined,
        commitMessage:
          !options.mergeRequestsFfOnlyEnabled &&
          this.commitMessage !== options.defaultMergeCommitMessage
            ? this.commitMessage.trim()
              ? this.commitMessage
              : undefined
            : undefined,
        squashCommitMessage:
          squash &&
          this.canEditSquashMessage &&
          this.squashMessage !== options.defaultSquashCommitMessage
            ? this.squashMessage.trim()
              ? this.squashMessage
              : undefined
            : undefined,
      },
      approve || pipeline
        ? (context, isCurrent) =>
            this.prepareMerge(context, isCurrent, sha, approve, pipeline)
        : undefined,
    );
    if (!approve && !pipeline && mode === 'immediate')
      this.startImmediateMerge();
    if (await request) {
      this.complete(scope, 'sent');
    } else if (this.immediateMerge && scope === this.currentScope) {
      runInAction(() => {
        this.immediateMerge = false;
        if (this.info.mergeRequestDetail?.state === 'opened')
          this.dialog.current?.showModal();
      });
    }
  }

  private async prepareMerge(
    {
      connection,
      project,
      mergeRequestIid,
    }: NonNullable<MrInfoModel['mergeContext']>,
    isCurrent: () => boolean,
    sha: string,
    approve: boolean,
    pipeline: MrMerge['pipeline'],
  ) {
    const checkCurrent = () => {
      if (
        !isCurrent() ||
        !this.info.canReviewCurrentHead ||
        this.signal.aborted ||
        this.scope !== this.currentScope
      )
        throw new LocalizedError('review.mergeChecksNotPassed');
    };
    if (approve) {
      await gitlabApi.approveMergeRequest(
        connection,
        project,
        mergeRequestIid,
        { sha },
      );
      checkCurrent();
      runInAction(() => {
        this.approve = false;
      });
    }
    if (pipeline) {
      await gitlabApi.cancelPipeline(connection, pipeline.project, pipeline.id);
      checkCurrent();
      runInAction(() => {
        this.cancelPipeline = false;
      });
    }
    const fresh = await gitlabApi.getMergeOptions(
      connection,
      project.path_with_namespace,
      mergeRequestIid,
      this.signal,
    );
    checkCurrent();
    const next = mergeMode(fresh);
    if (fresh.diffHeadSha !== sha || !next)
      throw new LocalizedError('review.mergeChecksNotPassed');
    if (next !== 'immediate') return next;
    this.startImmediateMerge();
    return undefined;
  }

  @actionBound
  private startImmediateMerge() {
    this.immediateMerge = true;
    this.dialog.current?.close();
  }

  @actionBound
  private complete(scope: string, outcome: 'sent' | 'cancelled') {
    if (scope !== this.scope || scope !== this.currentScope) return;
    this.dialog.current?.close();
    this.outcome = outcome;
  }
}
