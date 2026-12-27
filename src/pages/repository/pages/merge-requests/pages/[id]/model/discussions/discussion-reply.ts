import { actionBound, computed, observable, runInAction } from '@xmob/core';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { VM } from '@/shared/lib/view-models/vm';

interface Props {
  projectId: number;
  isSubmitting: boolean;
  submitBlocked: boolean;
  error: string | null;
  onSubmit: (body: string) => Promise<boolean>;
  onClearError: () => void;
}

export class DiscussionReplyVM extends VM<Props> {
  @observable accessor body = '';
  @observable private accessor isSending = false;
  @observable private accessor submitError: LocalizedError | null = null;

  @computed get isBusy() {
    return this.isSending || this.payload.isSubmitting;
  }

  @computed get canSubmit() {
    return !this.isBusy && !this.payload.submitBlocked && !!this.body.trim();
  }

  get error() {
    return this.payload.error || this.submitError?.message;
  }

  @actionBound changeBody(body: string) {
    this.body = body;
    this.clearError();
  }

  @actionBound async submit() {
    if (!this.canSubmit) return;
    const body = this.body;
    const signal = this.unmountSignal;
    this.clearError();
    this.isSending = true;

    try {
      const sent = await this.payload.onSubmit(body);
      if (sent && !signal.aborted && body === this.body) {
        runInAction(() => {
          this.body = '';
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
    if (this.payload.error) this.payload.onClearError();
  }
}
