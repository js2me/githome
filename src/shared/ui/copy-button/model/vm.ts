import { actionBound } from '@xmob/core';
import type { JSX } from 'solid-js';
import { ClipboardFeedback } from '@/shared/lib/clipboard-feedback';
import { VM } from '@/shared/lib/view-models/vm';
export class CopyButtonVM extends VM<{
  value: string;
  label?: string;
  ariaLabel?: string;
  className: string;
  icon?: JSX.Element;
  iconOnly?: boolean;
}> {
  readonly clipboard = new ClipboardFeedback(this.unmountSignal);
  @actionBound
  copy() {
    return this.clipboard.copy(() => this.payload.value);
  }
}
