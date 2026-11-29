import { actionBound, observable, reaction } from 'mobx';
import { createRef } from 'yummies/mobx';

export class WorkbenchPickerModel {
  readonly root = createRef<HTMLElement>();
  readonly trigger = createRef<HTMLButtonElement>();
  @observable accessor expanded = false;

  connect(count: () => number, signal: AbortSignal) {
    reaction(
      count,
      (value) => {
        if (!value) this.setExpanded(false);
      },
      { signal },
    );
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (
          this.expanded &&
          !this.root.current?.contains(event.target as Node)
        ) {
          this.setExpanded(false);
        }
      },
      { signal },
    );
    document.addEventListener(
      'keydown',
      (event) => {
        if (!this.expanded || event.defaultPrevented || event.key !== 'Escape')
          return;
        if (this.root.current?.contains(document.activeElement)) {
          event.preventDefault();
          this.closeAndFocus();
        } else this.setExpanded(false);
      },
      { signal },
    );
  }

  @actionBound setExpanded(expanded: boolean) {
    this.expanded = expanded;
  }

  @actionBound closeAndFocus() {
    this.setExpanded(false);
    this.trigger.current?.focus({ preventScroll: true });
  }
}
