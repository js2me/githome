import { actionBound, observableRef } from '@xmob/core';
import { ClipboardFeedback } from '@/shared/lib/clipboard-feedback';
import { VM } from '@/shared/lib/view-models/vm';

export class DiffFileCopyVM extends VM {
  @observableRef private accessor clipboard: ClipboardFeedback | undefined;

  get status() {
    return this.clipboard?.status ?? 'idle';
  }

  @actionBound copy(getValue: () => string | Promise<string>) {
    this.clipboard ??= new ClipboardFeedback(this.unmountSignal);
    return this.clipboard.copy(getValue);
  }
}
