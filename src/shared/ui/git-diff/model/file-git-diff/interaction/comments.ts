import { actionBound, computed, untracked } from '@xmob/core';
import type { CreateDiffCommentInput } from '@/shared/api/forge/review-contracts';
import { DraftNoteForm } from '@/shared/ui/add-to-review/model/draft';
import type { FileGitDiff } from '..';

export class FileGitDiffComments {
  readonly review = new DraftNoteForm(
    () => this.file.parent.payload.draftReview,
  );

  get isFileCommentOpen() {
    return this.file.draft.fileOpen;
  }

  @computed get initialFileCommentBody() {
    return this.isFileCommentOpen
      ? untracked(() => this.file.draft.fileComment.body)
      : '';
  }

  @computed get isEditingComment() {
    return (
      this.isFileCommentOpen ||
      Boolean(this.file.draft.imagePoint) ||
      Boolean(this.file.selection.formKey)
    );
  }

  @actionBound setFileCommentBody(body: string) {
    this.file.draft.fileComment.body = body;
    this.review.clearError();
  }

  constructor(private readonly file: FileGitDiff) {}

  private async post(send: () => Promise<boolean>) {
    const { parent, change } = this.file;
    const { autoReviewEnabled, fileReview } = parent.payload;
    const reviewMode = fileReview?.store.syncSignal;
    const posted = await send();
    if (
      posted &&
      autoReviewEnabled &&
      fileReview &&
      fileReview.store.syncSignal === reviewMode &&
      !parent.unmountSignal.aborted
    )
      fileReview.store.setReviewed(
        change,
        fileReview.head,
        fileReview.base,
        false,
      );
    return posted;
  }

  addComment(input: CreateDiffCommentInput, signal?: AbortSignal) {
    const { onAddComment } = this.file.parent.payload;
    return this.post(() =>
      signal ? onAddComment(input, signal) : onAddComment(input),
    );
  }

  @actionBound
  replyToThread(discussionId: string, body: string) {
    const { onReplyThread } = this.file.parent.payload;
    return onReplyThread
      ? this.post(() => onReplyThread(discussionId, body))
      : Promise.resolve(false);
  }

  @actionBound
  toggleFileCommentOpen() {
    if (this.review.blocked) return;
    this.review.clearError();
    this.file.draft.fileComment.body = '';
    this.file.draft.fileOpen = !this.isFileCommentOpen;
    this.file.selection.clearSelection();
  }

  @actionBound
  cancelFileComment() {
    this.review.clearError();
    this.file.draft.fileOpen = false;
    this.file.draft.fileComment.body = '';
    if (!this.file.parent.unmountSignal.aborted)
      this.file.parent.payload.onClearSubmitError();
  }

  @actionBound
  async submitFileComment(body: string, asDraft = false) {
    const { payload } = this.file.parent;
    if (!body.trim() || this.review.blocked || payload.isSubmittingComment)
      return;
    if (asDraft && (!payload.canComment || !this.isFileCommentOpen)) return;

    const { change } = this.file.meta;
    const input = {
      body,
      oldPath: change.old_path,
      newPath: change.new_path,
      oldLine: null,
      newLine: null,
    };
    this.review.clearError();
    if (asDraft && payload.submitCommentError) payload.onClearSubmitError();
    const success = asDraft
      ? await this.review.save((actions) => actions.addDiff(input))
      : await this.addComment(input);

    if (success && this.file.draft.fileComment.body === body) {
      this.cancelFileComment();
    }
  }
}
