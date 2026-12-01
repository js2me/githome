import { actionBound, observable, reaction } from 'mobx';
import { createRef } from 'yummies/mobx';

export class WorkbenchPickerModel {
  readonly root = createRef<HTMLElement>();
  readonly trigger = createRef<HTMLButtonElement>();
  private focusOnOpen = false;
  readonly navigation = createRef<HTMLElement>({
    onChange: (nav) => {
      if (!nav || !this.focusOnOpen) return;
      this.focusOnOpen = false;
      (
        nav.querySelector<HTMLButtonElement>('button:not(:disabled)') ?? nav
      ).focus({ preventScroll: true });
    },
  });
  @observable accessor expanded = false;

  private readonly isMac = /Mac|iPad|iPhone/.test(navigator.platform);
  readonly keyShortcut = this.isMac ? 'Meta+Shift+E' : 'Control+Shift+E';
  readonly shortcutHint = this.isMac ? '⌘⇧E' : 'Ctrl+Shift+E';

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
        if (event.defaultPrevented || event.isComposing) return;
        const primaryModifier = this.isMac
          ? event.metaKey && !event.ctrlKey
          : event.ctrlKey && !event.metaKey;
        if (
          event.shiftKey &&
          !event.altKey &&
          primaryModifier &&
          (event.code === 'KeyE' || event.key.toLowerCase() === 'e') &&
          count() > 0 &&
          this.trigger.current &&
          !document.querySelector('dialog[open]')
        ) {
          event.preventDefault();
          if (event.repeat) return;
          if (this.expanded) this.closeAndFocus();
          else {
            this.focusOnOpen = true;
            this.setExpanded(true);
          }
          return;
        }
        if (!this.expanded || event.key !== 'Escape') return;
        if (this.root.current?.contains(document.activeElement)) {
          event.preventDefault();
          this.closeAndFocus();
        } else this.setExpanded(false);
      },
      { signal },
    );
  }

  @actionBound setExpanded(expanded: boolean) {
    if (!expanded) this.focusOnOpen = false;
    this.expanded = expanded;
  }

  @actionBound closeAndFocus() {
    this.setExpanded(false);
    this.trigger.current?.focus({ preventScroll: true });
  }
}
