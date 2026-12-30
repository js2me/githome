import { actionBound, computed, observable, runInAction } from '@xmob/core';
import { createRef } from 'yummies/mobx';
import { ReplyDraft } from '@/shared/lib/diff/review-session/replies';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { VM } from '@/shared/lib/view-models/vm';
import {
  type DraftNoteActions,
  DraftNoteForm,
} from '@/shared/ui/add-to-review/model/draft';

interface Props {
  projectId: number;
  discussionId: string;
  draft?: ReplyDraft;
  draftReview?: DraftNoteActions;
  isSubmitting: boolean;
  submitBlocked: boolean;
  error: string | null;
  onSubmit: (body: string) => Promise<boolean>;
  onClearError: () => void;
  onClose?: () => void;
}

export class DiscussionReplyVM extends VM<Props> {
  readonly inputRef = createRef<HTMLTextAreaElement>({
    onSet: (element) => {
      if (this.payload.onClose && !this.body) element.focus();
    },
  });
  readonly review = new DraftNoteForm(() => this.payload.draftReview);
  private readonly localDraft = new ReplyDraft();
  @observable private accessor submitError: LocalizedError | null = null;

  get draft() {
    return this.payload.draft ?? this.localDraft;
  }

  get body() {
    return this.draft.body;
  }

  @computed get isBusy() {
    return (
      this.draft.sending || this.payload.isSubmitting || this.review.saving
    );
  }

  @computed get canSubmit() {
    return (
      !this.isBusy &&
      !this.review.uploading &&
      !this.payload.submitBlocked &&
      !!this.body.trim()
    );
  }

  get error() {
    return this.review.error || this.payload.error || this.submitError?.message;
  }

  @actionBound changeBody(body: string) {
    this.draft.body = body;
    this.clearError();
  }

  @actionBound cancel() {
    if (this.isBusy || this.review.uploading) return;
    this.clearError();
    this.draft.discard();
    this.payload.onClose?.();
  }

  @actionBound async submit(asDraft = false, resolve = false) {
    if (!this.canSubmit || (resolve && !asDraft)) return;
    const draft = this.draft;
    const discussionId = this.payload.discussionId;
    const signal = this.unmountSignal;
    this.clearError();

    try {
      const sent = await draft.submit((body) =>
        asDraft
          ? this.review.saveReply(discussionId, body, resolve)
          : this.payload.onSubmit(body),
      );
      if (
        sent &&
        !signal.aborted &&
        this.draft === draft &&
        this.payload.discussionId === discussionId
      )
        this.payload.onClose?.();
    } catch {
      if (!signal.aborted) {
        runInAction(() => {
          this.submitError = new LocalizedError('review.couldNotPostTheReply');
        });
      }
    }
  }

  private clearError() {
    this.submitError = null;
    this.review.clearError();
    if (this.payload.error) this.payload.onClearError();
  }
}
