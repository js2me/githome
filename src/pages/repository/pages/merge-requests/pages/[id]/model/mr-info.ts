import {
  action,
  actionBound,
  computed,
  observable,
  reaction,
  runInAction,
} from '@xmob/core';
import { CreateMrComment } from '@/features/merge-requests/model/create-mr-comment';
import { MergeRequestGitDiff } from '@/features/merge-requests/model/mr-git-diff';
import type { CreateDiffCommentInput } from '@/shared/api/forge/review-contracts';
import { gitlabApi } from '@/shared/api/gitlab';
import type {
  GitLabDiscussionDC,
  GitLabMergeRequestChangeDC,
  GitLabMergeRequestDC,
  GitLabMergeRequestVersionDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import { getCurrentUserId } from '@/shared/api/gitlab/endpoints/get-current-user';
import { getMergeRequestDetail } from '@/shared/api/gitlab/endpoints/merge-requests/get-merge-request-detail';
import type { GitLabMergeInput } from '@/shared/api/gitlab/endpoints/merge-requests/lifecycle/merge-merge-request';
import { reviewRevision } from '@/shared/api/gitlab/endpoints/merge-requests/versions/review-head';
import { createConnectionUserIdQuery } from '@/shared/api/gitlab/queries/connection-profile-query';
import {
  invalidateMergeRequestLists,
  updateMergeRequestDetailCache,
} from '@/shared/api/gitlab/queries/merge-requests/cache';
import {
  createMergeRequestApprovalsQuery,
  createMergeRequestDetailQuery,
  createMergeRequestDiscussionsQuery,
  createMergeRequestReviewersQuery,
} from '@/shared/api/gitlab/queries/merge-requests/detail';
import {
  canToggleDiscussionResolution,
  isDiscussionResolved,
} from '@/shared/lib/gitlab/discussions/diff-discussions';
import {
  buildMergeRequestApprovalView,
  type MergeRequestApprovalView,
} from '@/shared/lib/gitlab/merge-request-approval-view';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import {
  hasTransportFailure,
  isTransportError,
} from '@/shared/lib/query/transport-error';
import { resolveOwnThreadsOnApprovalKey } from '@/shared/lib/storage';
import type { Globals } from '@/shared/model/globals';
import { ReviewedFiles } from './changes/reviewed-files/reviewed-files';
import { DraftReview, draftAuthorId } from './draft-review/drafts';
import { MergeRequestReactions } from './reactions/merge-request-reactions';

export type MrReviewAction =
  | 'approve'
  | 'unapprove'
  | 'requestChanges'
  | 'cancelRequestChanges';

export type MrAction =
  | MrReviewAction
  | 'close'
  | 'merge'
  | 'cancelMerge'
  | 'draft';

export type MrInfoModelContext = {
  project: GitLabProjectDC;
  mergeRequestIid: number;
};

type MergeRequestTarget = {
  projectId: number;
  mergeRequestIid: number;
};

export interface MrInfoModelParams {
  globals: Globals;
  readonly abortSignal: AbortSignal;
  readonly target: () => MergeRequestTarget | false;
  readonly params: () => MrInfoModelContext | false;
  readonly getRequestedVersionId?: () => number | null;
  readonly getCompareVersionId?: () => number | null;
  readonly getIgnoreWhitespace?: () => boolean;
}

const MR_POLL_INTERVAL_MS = 20_000;
const MR_POLL_QUERY_OPTIONS = {
  refetchInterval: MR_POLL_INTERVAL_MS,
} as const;

function availableData<T>(query: { data: T | undefined; error: unknown }) {
  return query.error && !isTransportError(query.error) ? undefined : query.data;
}

const sortMergeRequestDiscussions = (
  discussions: GitLabDiscussionDC[],
): GitLabDiscussionDC[] => {
  return [...discussions]
    .filter((discussion) => discussion.notes.length > 0)
    .sort((left, right) => {
      const leftTime = new Date(left.notes[0].created_at).getTime();
      const rightTime = new Date(right.notes[0].created_at).getTime();
      return leftTime - rightTime;
    });
};

export class MrInfoModel {
  gitDiff: MergeRequestGitDiff;
  diffComment: CreateMrComment;
  readonly draftReview: DraftReview;
  readonly reviewedFiles: ReviewedFiles;
  readonly reactions: MergeRequestReactions;
  mergeRequestDetailQuery;
  mergeRequestDiscussionsQuery;
  currentUserQuery;
  mergeRequestApprovalsQuery;
  mergeRequestReviewersQuery;

  @observable accessor isSubmittingMrComment = false;
  @observable private accessor submitMrCommentErrorValue: Error | null = null;

  get submitMrCommentError() {
    return this.submitMrCommentErrorValue?.message ?? '';
  }
  @observable accessor resolvingDiscussionId = '';
  @observable private accessor resolveDiscussionErrorValue: Error | null = null;

  get resolveDiscussionError() {
    return this.resolveDiscussionErrorValue?.message ?? '';
  }
  @observable accessor replyingDiscussionId = '';
  @observable accessor replyDiscussionErrorKey = '';
  @observable private accessor replyDiscussionErrorValue: Error | null = null;

  get replyDiscussionError() {
    return this.replyDiscussionErrorValue?.message ?? '';
  }
  @observable accessor updatingNoteKey = '';
  @observable private accessor updateNoteErrorValue: Error | null = null;

  get updateNoteError() {
    return this.updateNoteErrorValue?.message ?? '';
  }
  @observable accessor deletingNoteKey = '';
  @observable accessor deleteNoteErrorKey = '';
  @observable private accessor deleteNoteErrorValue: Error | null = null;

  get deleteNoteError() {
    return this.deleteNoteErrorValue?.message ?? '';
  }
  @observable accessor actionInProgress = null as MrAction | null;
  @observable accessor viewingOtherDiff = false;
  @observable private accessor failedAction: MrAction | null = null;
  @observable private accessor actionErrorValue: Error | null = null;

  get reviewActionError() {
    return this.failedAction === 'close' ||
      this.failedAction === 'draft' ||
      this.failedAction === 'merge' ||
      this.failedAction === 'cancelMerge'
      ? ''
      : (this.actionErrorValue?.message ?? '');
  }

  get lifecycleActionError() {
    return this.failedAction === 'close' || this.failedAction === 'draft'
      ? (this.actionErrorValue?.message ?? '')
      : '';
  }
  get mergeActionError() {
    return this.failedAction === 'merge' || this.failedAction === 'cancelMerge'
      ? (this.actionErrorValue?.message ?? '')
      : '';
  }

  @actionBound
  clearMergeActionError() {
    if (this.failedAction === 'merge' || this.failedAction === 'cancelMerge') {
      this.failedAction = null;
      this.actionErrorValue = null;
    }
  }

  @observable accessor locallyCreatedDiscussionsKey = '';
  @observable accessor locallyCreatedDiscussions: GitLabDiscussionDC[] = [];

  constructor(private readonly options: MrInfoModelParams) {
    this.mergeRequestDetailQuery = createMergeRequestDetailQuery({
      globals: options.globals,
      abortSignal: options.abortSignal,
      queryOptions: {
        refetchInterval: ({ state }) =>
          (state.data as GitLabMergeRequestDC | undefined)?.state === 'locked'
            ? 2_000
            : MR_POLL_INTERVAL_MS,
        // The open-by-link flow may have just fetched this exact MR.
        staleTime: 10_000,
        refetchOnWindowFocus: true,
      },
      params: options.target,
    });

    this.gitDiff = new MergeRequestGitDiff({
      target: options.target,
      getRequestedVersionId: options.getRequestedVersionId,
      getCompareVersionId: options.getCompareVersionId,
      getIgnoreWhitespace: options.getIgnoreWhitespace,
      globals: options.globals,
      abortSignal: options.abortSignal,
      params: () => options.params(),
      getMergeRequestDetail: () => this.mergeRequestDetail,
    });

    const getDiffRefs = () => {
      if (this.gitDiff.readOnlyRows) return undefined;
      const version = this.gitDiff.selectedVersion;
      return version
        ? {
            base_sha: version.base_commit_sha,
            head_sha: version.head_commit_sha,
            start_sha: version.start_commit_sha,
          }
        : this.mergeRequestDetail?.diff_refs;
    };

    this.draftReview = new DraftReview({
      target: () => {
        const selected = options.target();
        const connection = options.globals.stores.settings.activeConnection;
        const mr = this.mergeRequestDetail;
        const authorId = draftAuthorId(this.currentUserQuery);
        if (
          !selected ||
          !connection ||
          !mr ||
          !authorId ||
          (connection.provider && connection.provider !== 'gitlab') ||
          mr.iid !== selected.mergeRequestIid ||
          (mr.project_id != null && mr.project_id !== selected.projectId)
        )
          return;
        return {
          connection,
          projectId: selected.projectId,
          iid: mr.iid,
          mergeRequestId: mr.id,
          authorId,
        };
      },
      profileFailed: () => !!this.currentUserQuery.error,
      refreshProfile: () => this.currentUserQuery.invalidate(),
      canResolveReply: (id) => {
        const thread = this.mergeRequestDiscussions?.find(
          (item) => item.id === id,
        );
        return (
          !!thread &&
          !thread.individual_note &&
          !thread.notes[0]?.system &&
          canToggleDiscussionResolution(thread) &&
          !isDiscussionResolved(thread)
        );
      },
      refs: () =>
        this.gitDiff.showingPreviousDiff || this.gitDiff.displayChanges === null
          ? undefined
          : getDiffRefs(),
      published: ({ connection, projectId }) => {
        invalidateMergeRequestLists(connection, projectId);
        void this.refreshMetadata().catch(() => undefined);
      },
    });

    this.diffComment = new CreateMrComment({
      globals: options.globals,
      params: () => options.params(),
      getDiffRefs,
      onDiscussionCreated: (discussion) => this.addLocalDiscussion(discussion),
    });

    this.mergeRequestDiscussionsQuery = createMergeRequestDiscussionsQuery({
      globals: options.globals,
      abortSignal: options.abortSignal,
      queryOptions: MR_POLL_QUERY_OPTIONS,
      params: () => {
        const mr = options.target();
        if (!mr) {
          return false;
        }

        return mr;
      },
    });

    const discussions = this.mergeRequestDiscussionsQuery;
    reaction(
      () =>
        isOnline() &&
        discussions.hasNextPage &&
        !discussions.isFetching &&
        !discussions.error,
      (loadMore) => {
        if (loadMore) void discussions.fetchNextPage();
      },
      { fireImmediately: true, signal: options.abortSignal },
    );

    this.currentUserQuery = createConnectionUserIdQuery(
      () =>
        options.target()
          ? options.globals.stores.settings.activeConnection
          : null,
      options.abortSignal,
    );

    this.reactions = new MergeRequestReactions({
      globals: options.globals,
      abortSignal: options.abortSignal,
      target: options.target,
      currentUserId: () => this.currentUserId,
    });
    this.reviewedFiles = new ReviewedFiles(this, options);

    this.mergeRequestApprovalsQuery = createMergeRequestApprovalsQuery({
      globals: options.globals,
      abortSignal: options.abortSignal,
      queryOptions: MR_POLL_QUERY_OPTIONS,
      params: () => {
        const mr = options.target();
        if (!mr) {
          return false;
        }

        return mr;
      },
    });

    this.mergeRequestReviewersQuery = createMergeRequestReviewersQuery({
      globals: options.globals,
      abortSignal: options.abortSignal,
      queryOptions: MR_POLL_QUERY_OPTIONS,
      params: () => {
        const mr = options.target();
        if (!mr) {
          return false;
        }

        return mr;
      },
    });
  }

  private get viewQueries() {
    return [
      this.mergeRequestDetailQuery,
      this.mergeRequestDiscussionsQuery,
      this.currentUserQuery,
      this.mergeRequestApprovalsQuery,
      this.mergeRequestReviewersQuery,
    ];
  }

  @computed
  get mergeRequestDetail(): GitLabMergeRequestDC | null {
    return this.mergeRequestDetailQuery.data ?? null;
  }

  @computed
  get mergeRequestChanges(): GitLabMergeRequestChangeDC[] | null {
    return this.gitDiff.changes;
  }

  @computed
  get diffVersions(): GitLabMergeRequestVersionDC[] {
    return this.gitDiff.versions;
  }

  @computed
  get selectedDiffVersionId(): number | null {
    return this.gitDiff.selectedVersionId;
  }

  @computed
  get isSubmittingDiffComment() {
    return this.diffComment.isSubmitting;
  }

  @computed
  get submitDiffCommentError() {
    return this.diffComment.submitError;
  }

  @computed
  get mergeRequestDiscussions(): GitLabDiscussionDC[] | null {
    const pages = this.mergeRequestDiscussionsQuery.data?.pages;
    if (!pages) {
      if (!this.mergeRequestDiscussionsQuery.isFetched) {
        return null;
      }

      return [];
    }
    const serverDiscussions = sortMergeRequestDiscussions(
      pages.flatMap((page) => page.items),
    );
    const localDiscussions =
      this.locallyCreatedDiscussionsKey === this.mergeRequestKey
        ? this.locallyCreatedDiscussions
        : [];

    if (localDiscussions.length === 0) {
      return serverDiscussions;
    }

    const discussionsById = new Map<string, GitLabDiscussionDC>();

    for (const discussion of [...localDiscussions, ...serverDiscussions]) {
      discussionsById.set(discussion.id, discussion);
    }

    return sortMergeRequestDiscussions([...discussionsById.values()]);
  }

  @computed
  get currentUserId(): number | null {
    return availableData(this.currentUserQuery) ?? null;
  }

  @computed
  get mergeRequestApprovals(): MergeRequestApprovalView | null {
    const approvalQueries = [
      this.currentUserQuery,
      this.mergeRequestApprovalsQuery,
      this.mergeRequestReviewersQuery,
    ];

    if (approvalQueries.some((query) => !query.isFetched && query.isPending)) {
      return null;
    }

    return buildMergeRequestApprovalView(
      this.currentUserId,
      availableData(this.mergeRequestApprovalsQuery) ?? null,
      availableData(this.mergeRequestReviewersQuery) ?? [],
    );
  }

  @computed
  get isLoading() {
    return (
      !this.mergeRequestDetailQuery.isFetched &&
      this.mergeRequestDetailQuery.isPending
    );
  }

  @computed
  get connectionFailed() {
    return (
      this.viewQueries.some(hasTransportFailure) ||
      this.gitDiff.connectionFailed
    );
  }

  @computed
  get requiresLatestVersion() {
    return this.viewingOtherDiff || this.gitDiff.requiresLatestVersion;
  }

  @computed
  get canReviewCurrentHead() {
    return (
      isOnline() &&
      !this.requiresLatestVersion &&
      !this.gitDiff.showingPreviousDiff &&
      !this.mergeRequestDetailQuery.error &&
      !(this.gitDiff.connectionFailed && !this.gitDiff.changes) &&
      !hasTransportFailure(this.mergeRequestDetailQuery)
    );
  }

  @computed
  get reviewHeadSha() {
    const request = this.mergeRequestDetail;
    const context = this.mergeContext;
    if (
      !request ||
      !context ||
      request.iid !== context.mergeRequestIid ||
      request.project_id !== context.project.id ||
      !this.canReviewCurrentHead ||
      this.options.abortSignal.aborted ||
      !reviewRevision(request)
    )
      return undefined;
    return request.sha;
  }

  @computed private get reviewPermissions() {
    if (
      !this.currentUserId ||
      this.currentUserQuery.error ||
      this.mergeRequestApprovalsQuery.error
    )
      return null;
    return this.mergeRequestApprovals;
  }

  @computed get canApproveCurrentHead() {
    const approval = this.reviewPermissions;
    return Boolean(
      this.reviewHeadSha &&
        approval?.current_user_can_approve &&
        !approval.current_user_approved,
    );
  }

  @computed get canRequestCurrentChanges() {
    const approval = this.reviewPermissions;
    const author = this.mergeRequestDetail?.author?.id;
    return Boolean(
      this.reviewHeadSha &&
        author &&
        author !== this.currentUserId &&
        approval &&
        (approval.current_user_can_approve || approval.current_user_approved) &&
        !approval.current_user_requested_changes,
    );
  }

  @computed
  get notCached() {
    return (
      !this.mergeRequestDetail &&
      (!isOnline() || hasTransportFailure(this.mergeRequestDetailQuery))
    );
  }

  @computed
  get discussionsUnavailable() {
    return (
      !this.mergeRequestDiscussionsQuery.data &&
      (!isOnline() || hasTransportFailure(this.mergeRequestDiscussionsQuery))
    );
  }

  @computed
  get isRefreshing() {
    return (
      this.viewQueries.some((query) => query.isFetching) ||
      this.gitDiff.changesQuery.isFetching
    );
  }

  @computed
  get changesErrorMessage() {
    return this.gitDiff.errorMessage;
  }

  @computed
  get errorMessage() {
    for (const query of [
      this.mergeRequestDetailQuery,
      this.mergeRequestDiscussionsQuery,
    ]) {
      const error = query.error;
      if (!error || isTransportError(error)) {
        continue;
      }

      return error instanceof Error
        ? error.message
        : t('review.couldNotLoadTheMergeRequest');
    }

    return null;
  }

  @computed
  get showLoadError() {
    return Boolean(this.errorMessage) && !this.isLoading;
  }

  @computed
  get detailView() {
    const mergeRequest = this.mergeRequestDetail;
    if (!mergeRequest) return null;

    const version = this.gitDiff.selectedVersion;
    return {
      mergeRequest,
      headRef: version
        ? version.head_commit_sha
        : mergeRequest.diff_refs?.head_sha,
      baseRef:
        this.gitDiff.comparison?.from ??
        (version
          ? version.base_commit_sha || version.start_commit_sha
          : mergeRequest.diff_refs?.base_sha ||
            mergeRequest.diff_refs?.start_sha),
      changes: this.gitDiff.displayChanges ?? [],
      changesError: this.changesErrorMessage,
      discussions: this.mergeRequestDiscussions,
      approvals: this.mergeRequestApprovals,
      diffVersions: this.diffVersions,
      selectedDiffVersionId: this.selectedDiffVersionId,
      selectedDiffVersion: this.gitDiff.selectedVersion,
      diffRevision: this.gitDiff.revision,
      isPreparingDiffs: this.gitDiff.isLoading,
      canCommentOnDiff:
        !this.gitDiff.readOnlyRows &&
        !this.gitDiff.showingPreviousDiff &&
        this.gitDiff.displayChanges !== null &&
        this.diffComment.canComment,
    };
  }

  private get mergeRequestKey() {
    const mr = this.options.params();
    if (!mr) {
      return '';
    }

    return `${mr.project.id}:${mr.mergeRequestIid}`;
  }

  @actionBound
  private addLocalDiscussion(discussion: GitLabDiscussionDC) {
    const localDiscussionsKey = this.mergeRequestKey;
    if (!localDiscussionsKey) {
      return;
    }

    const currentLocalDiscussions =
      this.locallyCreatedDiscussionsKey === localDiscussionsKey
        ? this.locallyCreatedDiscussions
        : [];

    this.locallyCreatedDiscussionsKey = localDiscussionsKey;
    this.locallyCreatedDiscussions = sortMergeRequestDiscussions([
      ...currentLocalDiscussions,
      discussion,
    ]);
  }

  @actionBound
  async submitDiffComment(input: CreateDiffCommentInput, signal?: AbortSignal) {
    return this.gitDiff.readOnlyRows ||
      this.gitDiff.showingPreviousDiff ||
      this.gitDiff.displayChanges === null
      ? false
      : this.diffComment.submit(input, signal);
  }

  @actionBound
  clearSubmitDiffCommentError() {
    this.diffComment.clearSubmitError();
  }

  @actionBound
  async submitMrComment(body: string) {
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();

    if (!connection || !mr) {
      this.submitMrCommentErrorValue = new LocalizedError(
        'review.noMergeRequestSelected',
      );
      return false;
    }

    if (!body.trim()) {
      this.submitMrCommentErrorValue = new LocalizedError(
        'review.enterAComment',
      );
      return false;
    }

    this.isSubmittingMrComment = true;
    this.submitMrCommentErrorValue = null;

    try {
      const createdDiscussion = await gitlabApi.createMergeRequestDiscussion(
        connection,
        mr.project,
        mr.mergeRequestIid,
        body,
      );

      runInAction(() => {
        this.addLocalDiscussion(createdDiscussion);
      });

      return true;
    } catch (error) {
      runInAction(() => {
        this.submitMrCommentErrorValue =
          error instanceof Error
            ? error
            : new LocalizedError('review.couldNotPostTheComment');
      });
      return false;
    } finally {
      runInAction(() => {
        this.isSubmittingMrComment = false;
      });
    }
  }

  @actionBound
  clearSubmitMrCommentError() {
    this.submitMrCommentErrorValue = null;
  }

  @actionBound
  selectDiffVersion(id: number | null) {
    this.gitDiff.selectVersion(id);
  }

  @action
  clearResolveDiscussionError() {
    this.resolveDiscussionErrorValue = null;
  }

  @actionBound
  clearReplyDiscussionError() {
    this.replyDiscussionErrorKey = '';
    this.replyDiscussionErrorValue = null;
  }

  @actionBound
  replyToDiscussionAndReopen(discussionId: string, body: string) {
    return this.replyToDiscussion(discussionId, body, true);
  }

  @actionBound
  async replyToDiscussion(
    discussionId: string,
    body: string,
    reopenResolved = false,
  ) {
    if (
      this.replyingDiscussionId ||
      this.resolvingDiscussionId === discussionId
    )
      return false;

    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();
    this.replyDiscussionErrorKey = discussionId;
    this.replyDiscussionErrorValue = null;

    if (!connection || !mr) {
      this.replyDiscussionErrorValue = new LocalizedError(
        'review.noMergeRequestSelected',
      );
      return false;
    }

    if (!body.trim()) {
      this.replyDiscussionErrorValue = new LocalizedError('review.enterAReply');
      return false;
    }

    const discussion = reopenResolved
      ? this.mergeRequestDiscussions?.find(({ id }) => id === discussionId)
      : undefined;
    const shouldReopen =
      discussion &&
      isDiscussionResolved(discussion) &&
      canToggleDiscussionResolution(discussion);
    this.replyingDiscussionId = discussionId;

    try {
      await gitlabApi.createMergeRequestDiscussionNote(
        connection,
        mr.project,
        mr.mergeRequestIid,
        discussionId,
        body,
      );

      if (shouldReopen) {
        await this.changeDiscussionResolution(discussionId, () =>
          gitlabApi.resolveMergeRequestDiscussion(
            connection,
            mr.project,
            mr.mergeRequestIid,
            discussionId,
            false,
          ),
        );
      }

      await this.refreshDiscussions();
      this.clearReplyDiscussionError();
      return true;
    } catch (error) {
      runInAction(() => {
        this.replyDiscussionErrorValue =
          error instanceof Error
            ? error
            : new LocalizedError('review.couldNotPostTheReply');
      });
      return false;
    } finally {
      runInAction(() => {
        this.replyingDiscussionId = '';
      });
    }
  }

  @actionBound
  clearUpdateNoteError() {
    this.updateNoteErrorValue = null;
  }

  @actionBound
  clearDeleteNoteError() {
    this.deleteNoteErrorKey = '';
    this.deleteNoteErrorValue = null;
  }

  @action
  resetMrAction() {
    this.actionInProgress = null;
    this.failedAction = null;
    this.actionErrorValue = null;
  }

  private refreshDiscussions() {
    return this.mergeRequestDiscussionsQuery.invalidate();
  }

  refreshMetadata() {
    return Promise.all([
      this.mergeRequestDetailQuery.invalidate(),
      this.mergeRequestReviewersQuery.invalidate(),
      this.mergeRequestApprovalsQuery.invalidate(),
      this.mergeRequestDiscussionsQuery.invalidate(),
    ]);
  }

  private invalidateMergeRequestView() {
    return Promise.all([
      this.mergeRequestDetailQuery.invalidate(),
      this.gitDiff.invalidate(),
      this.mergeRequestDiscussionsQuery.invalidate(),
      this.currentUserQuery.invalidate(),
      this.mergeRequestApprovalsQuery.invalidate(),
      this.mergeRequestReviewersQuery.invalidate(),
    ]);
  }

  private async runMrAction(
    action: MrAction,
    runner: (
      isCurrent: () => boolean,
    ) => Promise<void | Partial<GitLabMergeRequestDC>>,
  ) {
    if (this.actionInProgress) return false;

    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();

    if (!connection || !mr) {
      this.failedAction = action;
      this.actionErrorValue = new LocalizedError(
        'review.noMergeRequestSelected',
      );
      return false;
    }

    const actionMergeRequestKey = `${mr.project.id}:${mr.mergeRequestIid}`;
    const isCurrent = () => {
      const active = this.options.globals.stores.settings.activeConnection;
      return (
        active?.id === connection.id &&
        active.gitlabUrl === connection.gitlabUrl &&
        active.credentialsRevision === connection.credentialsRevision &&
        this.mergeRequestKey === actionMergeRequestKey
      );
    };
    this.actionInProgress = action;
    this.actionErrorValue = null;

    try {
      const updated = await runner(isCurrent);
      if (updated) {
        updateMergeRequestDetailCache(
          connection,
          mr.project.id,
          mr.mergeRequestIid,
          updated,
          !isCurrent(),
        );
      }

      if (!isCurrent()) {
        return true;
      }

      const refresh = this.invalidateMergeRequestView();
      if (action === 'merge' || action === 'cancelMerge') {
        // The mutation already updated the MR cache. Refresh related panels in the background.
        void refresh.catch(() => undefined);
      } else {
        await refresh;
      }
      return true;
    } catch (error) {
      runInAction(() => {
        if (isCurrent()) {
          this.failedAction = action;
          this.actionErrorValue =
            error instanceof Error
              ? error
              : new LocalizedError('common.couldNotCompleteTheAction');
        }
      });
      return false;
    } finally {
      runInAction(() => {
        if (isCurrent()) {
          this.actionInProgress = null;
        }
      });
    }
  }

  get mergeContext() {
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();
    return connection && mr ? { connection, ...mr } : null;
  }

  @actionBound
  async merge(
    input: GitLabMergeInput,
    prepare?: (
      context: NonNullable<MrInfoModel['mergeContext']>,
      isCurrent: () => boolean,
    ) => Promise<GitLabMergeInput['strategy']>,
  ) {
    const context = this.mergeContext;
    const mr = this.mergeRequestDetail;
    if (
      !context ||
      !this.canReviewCurrentHead ||
      mr?.state !== 'opened' ||
      mr.draft ||
      mr.work_in_progress ||
      !input.sha
    )
      return false;

    return this.runMrAction('merge', async (isCurrent) => {
      try {
        const strategy = prepare
          ? await prepare(context, isCurrent)
          : input.strategy;
        if (!isCurrent() || !this.canReviewCurrentHead)
          throw new LocalizedError('review.mergeChecksNotPassed');
        return await gitlabApi.mergeMergeRequest(
          context.connection,
          context.project.path_with_namespace,
          context.mergeRequestIid,
          { ...input, strategy },
        );
      } catch (error) {
        // A previous step may have succeeded even when the merge failed.
        if (prepare && isCurrent())
          void this.refreshMetadata().catch(() => undefined);
        throw error;
      }
    });
  }

  @actionBound
  async cancelMerge(
    cancelTrain?: (
      isCurrent: () => boolean,
    ) => Promise<Partial<GitLabMergeRequestDC>>,
  ) {
    const context = this.mergeContext;
    if (!context || this.mergeRequestDetail?.state !== 'opened') return false;
    return this.runMrAction(
      'cancelMerge',
      cancelTrain ??
        (() =>
          gitlabApi.cancelAutoMerge(
            context.connection,
            context.project.id,
            context.mergeRequestIid,
          )),
    );
  }

  @actionBound
  async toggleDraft() {
    const context = this.mergeContext;
    const mr = this.mergeRequestDetail;
    if (!context || mr?.state !== 'opened') return false;

    return this.runMrAction('draft', () =>
      gitlabApi.setMergeRequestDraft(
        context.connection,
        context.project.id,
        context.mergeRequestIid,
        mr.title,
        !(mr.draft || mr.work_in_progress),
      ),
    );
  }

  @actionBound
  async close() {
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();
    if (!connection || !mr || this.mergeRequestDetail?.state !== 'opened')
      return false;

    return this.runMrAction('close', () =>
      gitlabApi.closeMergeRequest(
        connection,
        mr.project.id,
        mr.mergeRequestIid,
      ),
    );
  }

  @actionBound
  async approve() {
    const headSha = this.reviewHeadSha;
    if (!headSha || !this.canApproveCurrentHead) return false;
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();

    if (!connection || !mr) {
      this.actionErrorValue = new LocalizedError(
        'review.noMergeRequestSelected',
      );
      return false;
    }

    const resolveOwnThreads = resolveOwnThreadsOnApprovalKey.value;
    const currentUserId = resolveOwnThreads ? this.currentUserId : null;

    return this.runMrAction('approve', async (isCurrent) => {
      await gitlabApi.approveMergeRequest(
        connection,
        mr.project,
        mr.mergeRequestIid,
        {
          sha: headSha,
        },
      );

      if (!resolveOwnThreads) return;

      try {
        const [userId, discussions] = await Promise.all([
          currentUserId ?? getCurrentUserId(connection),
          gitlabApi.getMergeRequestDiscussions(
            connection,
            mr.project,
            mr.mergeRequestIid,
          ),
        ]);
        if (userId == null) throw new Error('Missing GitLab user ID');

        const ownOpenDiscussions = discussions.filter((discussion) => {
          const firstNote = discussion.notes[0];
          return (
            !firstNote?.system &&
            firstNote?.author?.id === userId &&
            canToggleDiscussionResolution(discussion) &&
            !isDiscussionResolved(discussion)
          );
        });
        const results = await Promise.allSettled(
          ownOpenDiscussions.map(({ id }) =>
            gitlabApi.resolveMergeRequestDiscussion(
              connection,
              mr.project,
              mr.mergeRequestIid,
              id,
              true,
            ),
          ),
        );
        if (results.some(({ status }) => status === 'rejected')) {
          throw new Error('Some GitLab discussions could not be resolved');
        }
      } catch {
        if (isCurrent()) {
          runInAction(() => {
            this.failedAction = 'approve';
            this.actionErrorValue = new LocalizedError(
              'review.approvedButCouldNotResolveOwnThreads',
            );
          });
        }
      }
    });
  }

  @actionBound
  async unapprove() {
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();

    if (!connection || !mr) {
      this.actionErrorValue = new LocalizedError(
        'review.noMergeRequestSelected',
      );
      return false;
    }

    return this.runMrAction('unapprove', () =>
      gitlabApi.unapproveMergeRequest(
        connection,
        mr.project,
        mr.mergeRequestIid,
      ),
    );
  }

  @actionBound
  async requestChanges() {
    if (!this.canRequestCurrentChanges) return false;
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();

    if (!connection || !mr) {
      this.actionErrorValue = new LocalizedError(
        'review.noMergeRequestSelected',
      );
      return false;
    }

    const expected = reviewRevision(this.mergeRequestDetail, true);
    const signal = this.options.abortSignal;
    // RequestChanges has no SHA precondition. EnsureReviewer may require
    // another mutation. Recheck the revision after each network round trip.
    return this.runMrAction('requestChanges', (isCurrent) =>
      gitlabApi.requestMergeRequestChanges(
        connection,
        mr.project,
        mr.mergeRequestIid,
        signal,
        async () => {
          if (!expected || !isCurrent() || !this.canRequestCurrentChanges)
            throw new LocalizedError('review.latestVersionRequired');
          const latest = await getMergeRequestDetail(
            connection,
            mr.project.id,
            mr.mergeRequestIid,
            signal,
          );
          if (
            !isCurrent() ||
            !this.canRequestCurrentChanges ||
            reviewRevision(latest, true) !== expected ||
            reviewRevision(this.mergeRequestDetail, true) !== expected
          )
            throw new LocalizedError('review.latestVersionRequired');
          signal.throwIfAborted();
        },
        this.mergeRequestApprovals?.current_user_approved === true,
      ),
    );
  }

  @actionBound
  async cancelRequestChanges() {
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();

    if (!connection || !mr) {
      this.actionErrorValue = new LocalizedError(
        'review.noMergeRequestSelected',
      );
      return false;
    }

    return this.runMrAction('cancelRequestChanges', () =>
      gitlabApi.cancelMergeRequestRequestedChanges(
        connection,
        mr.project,
        mr.mergeRequestIid,
      ),
    );
  }

  @actionBound
  async resolveDiscussion(discussionId: string, resolved: boolean) {
    if (this.replyingDiscussionId === discussionId) return false;

    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();

    if (!connection || !mr) {
      this.resolveDiscussionErrorValue = new LocalizedError(
        'review.noMergeRequestSelected',
      );
      return false;
    }

    return this.changeDiscussionResolution(discussionId, async () => {
      await gitlabApi.resolveMergeRequestDiscussion(
        connection,
        mr.project,
        mr.mergeRequestIid,
        discussionId,
        resolved,
      );

      await this.refreshDiscussions();
    });
  }

  private async changeDiscussionResolution(
    discussionId: string,
    update: () => Promise<unknown>,
  ) {
    runInAction(() => {
      this.resolvingDiscussionId = discussionId;
      this.resolveDiscussionErrorValue = null;
    });

    try {
      await update();
      return true;
    } catch (error) {
      runInAction(() => {
        this.resolveDiscussionErrorValue =
          error instanceof Error
            ? error
            : new LocalizedError('review.couldNotUpdateTheThreadStatus');
      });
      return false;
    } finally {
      runInAction(() => {
        if (this.resolvingDiscussionId === discussionId)
          this.resolvingDiscussionId = '';
      });
    }
  }

  @actionBound
  async updateDiscussionNote(
    discussionId: string,
    noteId: number,
    body: string,
  ) {
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();

    if (!connection || !mr) {
      this.updateNoteErrorValue = new LocalizedError(
        'review.noMergeRequestSelected',
      );
      return false;
    }

    if (!body.trim()) {
      this.updateNoteErrorValue = new LocalizedError('review.enterAComment');
      return false;
    }

    const noteKey = `${discussionId}:${noteId}`;
    this.updatingNoteKey = noteKey;
    this.updateNoteErrorValue = null;

    try {
      await gitlabApi.updateMergeRequestDiscussionNote(
        connection,
        mr.project,
        mr.mergeRequestIid,
        discussionId,
        noteId,
        body,
      );

      await this.refreshDiscussions();

      return true;
    } catch (error) {
      runInAction(() => {
        this.updateNoteErrorValue =
          error instanceof Error
            ? error
            : new LocalizedError('review.couldNotUpdateTheComment');
      });
      return false;
    } finally {
      runInAction(() => {
        this.updatingNoteKey = '';
      });
    }
  }

  @actionBound
  async deleteDiscussionNote(discussionId: string, noteId: number) {
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();
    const noteKey = `${discussionId}:${noteId}`;

    this.deleteNoteErrorKey = noteKey;
    this.deleteNoteErrorValue = null;

    if (!connection || !mr) {
      this.deleteNoteErrorValue = new LocalizedError(
        'review.noMergeRequestSelected',
      );
      return false;
    }

    this.deletingNoteKey = noteKey;

    try {
      await gitlabApi.deleteMergeRequestDiscussionNote(
        connection,
        mr.project,
        mr.mergeRequestIid,
        discussionId,
        noteId,
      );

      runInAction(() => {
        this.locallyCreatedDiscussions = this.locallyCreatedDiscussions.flatMap(
          (discussion) => {
            if (discussion.id !== discussionId) {
              return [discussion];
            }

            const notes = discussion.notes.filter((note) => note.id !== noteId);
            return notes.length > 0 ? [{ ...discussion, notes }] : [];
          },
        );
      });

      await this.refreshDiscussions();
      this.clearDeleteNoteError();
      return true;
    } catch (error) {
      runInAction(() => {
        this.deleteNoteErrorValue =
          error instanceof Error
            ? error
            : new LocalizedError('review.couldNotDeleteTheComment');
      });
      return false;
    } finally {
      runInAction(() => {
        this.deletingNoteKey = '';
      });
    }
  }

  @actionBound
  loadDiffFileContent(filePath: string, ref: string, priority = false) {
    return this.gitDiff.loadFileContent(filePath, ref, priority);
  }
}
