import { actionBound, computed, observable } from '@xmob/core';
import { createRef } from 'yummies/mobx';
import { isReviewMessageEmoji } from '@/shared/lib/reviewed-files/message-settings';
import { VM } from '@/shared/lib/view-models/vm';

interface PickerProps {
  value: string;
  onChange: (emoji: string) => void;
}

export class ReviewMessageEmojiPickerVM extends VM<PickerProps> {
  readonly trigger = createRef<HTMLButtonElement>();
  @observable accessor open = false;
  @observable accessor draft = '';

  @computed
  get validDraft() {
    return isReviewMessageEmoji(this.draft.trim());
  }

  @actionBound
  setDraft(value: string) {
    this.draft = value;
  }

  @actionBound
  toggle() {
    this.draft = '';
    this.open = !this.open;
  }

  @actionBound
  close() {
    this.open = false;
  }

  @actionBound
  select(emoji: string) {
    this.payload.onChange(emoji);
    this.close();
    this.trigger.current?.focus();
  }

  @actionBound
  submit() {
    if (this.validDraft) this.select(this.draft.trim());
  }
}
