import { actionBound, computed, observable, runInAction } from '@xmob/core';
import { createRef } from 'yummies/mobx';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { VM } from '@/shared/lib/view-models/vm';
import {
  type DraftNoteActions,
  DraftNoteForm,
} from '@/shared/ui/add-to-review/model/draft';

interface Props {
  projectId: number;
  discussionId: string;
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
      if (this.payload.onClose) element.focus();
    },
  });
  readonly review = new DraftNoteForm(() => this.payload.draftReview);
  @observable accessor body = '';
  @observable private accessor isSending = false;
  @observable private accessor submitError: LocalizedError | null = null;

  @computed get isBusy() {
    return this.isSending || this.payload.isSubmitting || this.review.saving;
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
    this.body = body;
    this.clearError();
  }

  @actionBound async submit(asDraft = false) {
    if (!this.canSubmit) return;
    const body = this.body;
    const discussionId = this.payload.discussionId;
    const signal = this.unmountSignal;
    this.clearError();
    this.isSending = true;

    try {
      const sent = asDraft
        ? await this.review.save((actions) =>
            actions.addReply(discussionId, body),
          )
        : await this.payload.onSubmit(body);
      if (
        sent &&
        !signal.aborted &&
        body === this.body &&
        this.payload.discussionId === discussionId
      ) {
        runInAction(() => {
          this.body = '';
          this.payload.onClose?.();
        });
      }
    } catch {
      if (!signal.aborted) {
        runInAction(() => {
          this.submitError = new LocalizedError('review.couldNotPostTheReply');
        });
      }
    } finally {
      if (!signal.aborted) {
        runInAction(() => {
          this.isSending = false;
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
