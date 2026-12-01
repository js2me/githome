import { actionBound, computed, observable, runInAction } from 'mobx';
import { createRef } from 'yummies/mobx';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { VM } from '@/shared/lib/view-models/vm';

interface Props {
  projectId: number;
  isSubmitting: boolean;
  error: string | null;
  onSubmit: (body: string) => Promise<boolean>;
  onClearError: () => void;
}

export class DiscussionReplyVM extends VM<Props> {
  @observable accessor isOpen = false;
  @observable accessor body = '';
  @observable private accessor isSending = false;
  @observable private accessor submitError: LocalizedError | null = null;
  private restoreFocus = false;

  readonly inputRef = createRef<HTMLTextAreaElement>({
    onSet: (element) => element.focus({ preventScroll: true }),
  });
  readonly triggerRef = createRef<HTMLButtonElement>({
    onSet: (element) => {
      if (!this.restoreFocus) return;
      this.restoreFocus = false;
      element.focus({ preventScroll: true });
    },
  });

  @computed get isBusy() {
    return this.isSending || this.payload.isSubmitting;
  }

  get error() {
    return this.payload.error || this.submitError?.message;
  }

  @actionBound open() {
    this.clearError();
    this.isOpen = true;
  }

  @actionBound changeBody(body: string) {
    this.body = body;
    this.clearError();
  }

  @actionBound cancel() {
    if (this.isBusy) return;
    this.clearError();
    this.close();
  }

  @actionBound async submit() {
    if (!this.body.trim() || this.isBusy) return;
    const body = this.body;
    const signal = this.unmountSignal;
    this.clearError();
    this.isSending = true;

    try {
      const sent = await this.payload.onSubmit(body);
      if (sent && !signal.aborted && body === this.body) {
        runInAction(() => this.close());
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

  private close() {
    this.restoreFocus = true;
    this.isOpen = false;
    this.body = '';
  }
}
