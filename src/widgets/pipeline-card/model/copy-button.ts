import { actionBound } from 'mobx';
import { ClipboardFeedback } from '@/shared/lib/clipboard-feedback';
import { VM } from '@/shared/lib/view-models/vm';

export class PipelineCopyButtonVM extends VM<{
  value: string;
  label: string;
  className: string;
  compactLabel?: string;
}> {
  readonly clipboard = new ClipboardFeedback(this.unmountSignal);

  @actionBound
  copy() {
    return this.clipboard.copy(() => this.payload.value);
  }
}
