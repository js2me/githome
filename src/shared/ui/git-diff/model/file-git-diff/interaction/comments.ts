import { actionBound, computed, untracked } from '@xmob/core';
import type { CreateDiffCommentInput } from '@/shared/api/forge/review-contracts';
import type { FileGitDiff } from '..';

export class FileGitDiffComments {
  get isFileCommentOpen() {
    return this.file.draft.fileOpen;
  }

  @computed get initialFileCommentBody() {
    return this.isFileCommentOpen
      ? untracked(() => this.file.draft.fileComment.body)
      : '';
  }

  @computed get isEditingComment() {
    return this.isFileCommentOpen || Boolean(this.file.selection.formKey);
  }

  @actionBound setFileCommentBody(body: string) {
    this.file.draft.fileComment.body = body;
  }

  constructor(private readonly file: FileGitDiff) {}

  private async post(send: () => Promise<boolean>) {
    const { parent, change } = this.file;
    const { autoReviewEnabled, fileReview } = parent.payload;
    const posted = await send();
    if (
      posted &&
      autoReviewEnabled &&
      fileReview &&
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
    this.file.draft.fileComment.body = '';
    this.file.draft.fileOpen = !this.isFileCommentOpen;
    this.file.selection.clearSelection();
  }

  @actionBound
  cancelFileComment() {
    this.file.draft.fileOpen = false;
    this.file.draft.fileComment.body = '';
    if (!this.file.parent.unmountSignal.aborted)
      this.file.parent.payload.onClearSubmitError();
  }

  @actionBound
  async submitFileComment(body: string) {
    const trimmedBody = body.trim();
    if (!trimmedBody) {
      return;
    }

    const { change } = this.file.meta;
    const success = await this.addComment({
      body: trimmedBody,
      oldPath: change.old_path,
      newPath: change.new_path,
      oldLine: null,
      newLine: null,
    });

    if (success && this.file.draft.fileComment.body === body) {
      this.cancelFileComment();
    }
  }
}
