import {
  actionBound,
  computed,
  observable,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import { blockHistoryWhile } from 'mobx-location-history';
import type {
  CreateDiffCommentInput,
  ReviewDiscussion,
} from '@/shared/api/forge/review-contracts';
import { commitTargetKey } from '@/shared/api/gitlab/endpoints/repository/commits/apply';
import {
  type CommitDiscussionChange,
  discussionsPath,
  writeCommitDiscussion,
} from '@/shared/api/gitlab/endpoints/repository/commits/discussions';
import { createConnectionUserIdQuery } from '@/shared/api/gitlab/queries/connection-profile-query';
import { createInfiniteGitlabQuery } from '@/shared/api/gitlab/queries/core/create-query';
import { ReviewDiffDrafts } from '@/shared/lib/diff/review-session/drafts';
import { DiscussionDrafts } from '@/shared/lib/diff/review-session/replies';
import { DiscussionNoteEdits } from '@/shared/lib/gitlab/discussions/discussion-note-editor';
import {
  canEditGitLabNote,
  getDiscussionNoteKey,
} from '@/shared/lib/gitlab/discussions/note-permissions';
import { t } from '@/shared/lib/i18n';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { ProjectResourcePageVM } from '../vm';

class CommitDrafts extends DiscussionDrafts {
  readonly edits = new DiscussionNoteEdits();
  readonly files = new ReviewDiffDrafts();
  readonly controller = new AbortController();
  @observable accessor commentsOpen = false;
  @observable accessor threaded = true;
  @observable accessor uploading = false;
  @observable accessor posted = false;
}

const noteKey = (change?: CommitDiscussionChange) =>
  change && 'noteId' in change
    ? getDiscussionNoteKey(change.discussion.id, change.noteId)
    : null;

export class CommitDiscussions {
  readonly query;
  private readonly profile;
  @observableRef accessor drafts = new CommitDrafts();
  @observableRef accessor pending: CommitDiscussionChange | undefined;
  @observableRef accessor failure:
    | { change: CommitDiscussionChange; message: string }
    | undefined;

  constructor(private readonly page: ProjectResourcePageVM) {
    const { globals, unmountSignal } = page;
    this.query = createInfiniteGitlabQuery<ReviewDiscussion>({
      globals,
      abortSignal: unmountSignal,
      params: () => {
        const target = page.commitInfo.target;
        return (
          target && { path: discussionsPath(target), query: { per_page: 50 } }
        );
      },
      queryOptions: { retry: false, refetchOnMount: 'always' },
    });
    this.profile = createConnectionUserIdQuery(
      () => page.commitInfo.target?.connection ?? null,
      unmountSignal,
    );
    reaction(
      () => this.key,
      () => {
        this.drafts.controller.abort();
        this.drafts = new CommitDrafts();
        this.pending = undefined;
        this.failure = undefined;
      },
      { signal: unmountSignal },
    );
    blockHistoryWhile(() => !!this.pending, {
      history: globals.history,
      signal: unmountSignal,
      blocker: () => {},
    });
  }

  get key() {
    const target = this.page.commitInfo.target;
    return target && commitTargetKey(target);
  }
  @computed get all() {
    const discussions =
      this.query.data?.pages.flatMap(({ items }) => items) ?? [];
    return [
      ...new Map(
        discussions
          .filter((item) => item.id && item.notes?.length)
          .map((discussion) => [discussion.id, discussion]),
      ).values(),
    ];
  }
  @computed get count() {
    return this.all.reduce(
      (total, discussion) => total + discussion.notes.length,
      0,
    );
  }
  @computed get canWrite() {
    const { access } = this.page.commitActions;
    const project = access.data;
    return !!(
      this.key &&
      this.query.data &&
      project &&
      project.id === this.page.projectId &&
      !access.error &&
      !project.archived &&
      !project.marked_for_deletion_on &&
      !project.marked_for_deletion_at &&
      project.repository_access_level !== 'disabled'
    );
  }
  get canPost() {
    return (
      this.canWrite &&
      isOnline() &&
      !this.pending &&
      !this.drafts.uploading &&
      !!this.drafts.generalDraft.trim()
    );
  }
  get currentUserId() {
    return this.profile.error ? null : (this.profile.data ?? null);
  }
  @computed get markdownScope() {
    const target = this.page.commitInfo.target;
    if (target)
      return {
        connection: target.connection,
        projectId: target.projectId,
        projectPath: this.page.project?.path_with_namespace ?? '',
      };
    return undefined;
  }
  @computed get imageReview() {
    const key = this.key;
    return {
      start: this.page.commitInfo.parents[0],
      drafts: [],
      openDraft: () => {},
      validate: async (signal: AbortSignal) =>
        !signal.aborted && !!key && this.key === key && this.canWrite,
    };
  }

  @actionBound viewComments(open: boolean) {
    this.drafts.commentsOpen = open;
  }
  @actionBound setThreaded(value: boolean) {
    this.drafts.threaded = value;
  }
  @actionBound setUploading(value: boolean) {
    this.drafts.uploading = value;
  }
  @actionBound setComment(body: string) {
    this.drafts.generalDraft = body;
    this.drafts.posted = false;
    this.clearGeneralError();
  }
  @actionBound clearGeneralError() {
    if (
      this.failure?.change.kind === 'comment' ||
      this.failure?.change.kind === 'thread'
    )
      this.failure = undefined;
  }
  @actionBound clearDiffError() {
    if (this.failure?.change.kind === 'inline') this.failure = undefined;
  }
  @actionBound clearEditError() {
    if (this.failure?.change.kind === 'edit') this.failure = undefined;
  }
  @actionBound clearDeleteError() {
    if (this.failure?.change.kind === 'delete') this.failure = undefined;
  }
  @actionBound clearReplyError() {
    if (this.failure?.change.kind === 'reply') this.failure = undefined;
  }

  @actionBound async submit() {
    if (!this.canPost) return;
    const { drafts } = this;
    const body = drafts.generalDraft;
    drafts.posted = false;
    if (
      (await this.write({
        kind: drafts.threaded ? 'thread' : 'comment',
        body,
      })) &&
      this.drafts === drafts &&
      drafts.generalDraft === body
    )
      runInAction(() => {
        drafts.generalDraft = '';
        drafts.posted = true;
      });
  }
  @actionBound async addInline(
    input: CreateDiffCommentInput,
    signal?: AbortSignal,
  ) {
    const parent = this.page.commitInfo.parents[0];
    if (
      !parent ||
      !this.page.diff.data?.pages.some(({ items }) =>
        items.some(
          (change) =>
            change.old_path === input.oldPath &&
            change.new_path === input.newPath,
        ),
      )
    )
      return false;
    return this.write({ kind: 'inline', input, parent }, signal);
  }
  @actionBound async reply(id: string, body: string) {
    const discussion = this.all.find((thread) => thread.id === id);
    return !!discussion && this.write({ kind: 'reply', discussion, body });
  }
  private editable(id: string, noteId: number) {
    const discussion = this.all.find((thread) => thread.id === id);
    const note = discussion?.notes.find((note) => note.id === noteId);
    return note && canEditGitLabNote(note, this.currentUserId)
      ? discussion
      : undefined;
  }
  @actionBound async update(id: string, noteId: number, body: string) {
    const discussion = this.editable(id, noteId);
    return (
      !!discussion && this.write({ kind: 'edit', discussion, noteId, body })
    );
  }
  @actionBound async remove(id: string, noteId: number) {
    const discussion = this.editable(id, noteId);
    return !!discussion && this.write({ kind: 'delete', discussion, noteId });
  }

  private publish(result: ReviewDiscussion) {
    this.query.setData((data) => {
      if (!data?.pages.length) return data;
      const exists = data.pages.some(({ items }) =>
        items.some((thread) => thread.id === result.id),
      );
      return {
        ...data,
        pages: data.pages.map((page, index) => ({
          ...page,
          items:
            !exists && index === 0
              ? [result, ...page.items]
              : page.items.flatMap((thread) =>
                  thread.id !== result.id
                    ? [thread]
                    : result.notes.length
                      ? [result]
                      : [],
                ),
        })),
      };
    });
  }

  @actionBound private async write(
    change: CommitDiscussionChange,
    viewSignal?: AbortSignal,
  ) {
    const target = this.page.commitInfo.target;
    if (this.pending || !this.canWrite || !target) return false;
    const { drafts } = this;
    const signal = AbortSignal.any([
      this.page.unmountSignal,
      drafts.controller.signal,
      ...(viewSignal ? [viewSignal] : []),
    ]);
    this.pending = change;
    this.failure = undefined;
    try {
      const result = await writeCommitDiscussion(target, change, signal);
      if (signal.aborted || this.key !== commitTargetKey(target)) return false;
      // The server returns a full thread or note, except for single comments.
      if (result) this.publish(result);
      else await this.query.refetch();
      return true;
    } catch (error) {
      if (!signal.aborted)
        runInAction(() => {
          this.failure = {
            change,
            message:
              error instanceof Error
                ? error.message
                : t('common.couldNotCompleteTheAction'),
          };
        });
      return false;
    } finally {
      if (this.drafts === drafts)
        runInAction(() => {
          this.pending = undefined;
        });
    }
  }

  get generalError() {
    return this.failure?.change.kind === 'comment' ||
      this.failure?.change.kind === 'thread'
      ? this.failure.message
      : null;
  }
  @computed get threadActions() {
    const { failure, pending } = this;
    const failed = failure?.change;
    return {
      currentUserId: this.currentUserId,
      markdownScope: this.markdownScope,
      replyingDiscussionId:
        pending?.kind === 'reply' ? pending.discussion.id : null,
      replyErrorDiscussionId:
        failed?.kind === 'reply' ? failed.discussion.id : null,
      replyError: failed?.kind === 'reply' ? failure?.message : null,
      onClearReplyError: this.clearReplyError,
      updatingNoteKey: pending?.kind === 'edit' ? noteKey(pending) : null,
      deletingNoteKey: pending?.kind === 'delete' ? noteKey(pending) : null,
      updateNoteError: failed?.kind === 'edit' ? failure?.message : null,
      deleteNoteErrorKey: failed?.kind === 'delete' ? noteKey(failed) : null,
      deleteNoteError: failed?.kind === 'delete' ? failure?.message : null,
      onClearUpdateNoteError: this.clearEditError,
      onClearDeleteNoteError: this.clearDeleteError,
    };
  }
}
