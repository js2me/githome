import { actionBound, observable, reaction } from 'mobx';
import { createRef } from 'yummies/mobx';

const rowSelector = '[data-workbench-row]';

export class WorkbenchPickerModel {
  readonly root = createRef<HTMLElement>();
  readonly trigger = createRef<HTMLButtonElement>();
  private focusOnOpen = false;
  readonly navigation = createRef<HTMLElement>({
    onChange: (nav) => {
      if (!nav || !this.focusOnOpen) return;
      this.focusOnOpen = false;
      this.focusRow(nav, nav.querySelector(rowSelector));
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
        if (!this.expanded) return;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          this.moveRowFocus(event, event.key === 'ArrowDown' ? 1 : -1);
          return;
        }
        if (event.key !== 'Escape') return;
        if (this.root.current?.contains(document.activeElement)) {
          event.preventDefault();
          this.closeAndFocus();
        } else this.setExpanded(false);
      },
      { signal },
    );
  }

  private moveRowFocus(event: KeyboardEvent, direction: 1 | -1) {
    const nav = this.navigation.current;
    const active = document.activeElement;
    if (
      !nav ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      active?.closest('input, textarea, select, [contenteditable="true"]') ||
      document.querySelector('dialog[open]')
    )
      return;

    const rows = [...nav.querySelectorAll(rowSelector)].filter(
      (row) => row.getClientRects().length > 0,
    );
    if (!rows.length) return;
    const currentRow = active?.closest(rowSelector);
    const index = currentRow ? rows.indexOf(currentRow) : -1;
    const next =
      index < 0 ? (direction === 1 ? 0 : rows.length - 1) : index + direction;
    event.preventDefault();
    if (rows[next]) this.focusRow(nav, rows[next]);
  }

  private focusRow(nav: HTMLElement, row: Element | null) {
    const button = row?.querySelector<HTMLButtonElement>(
      ':scope > button:not(:disabled)',
    );
    (button ?? nav).focus({ preventScroll: true });
    if (!row) return;

    const { top, bottom } = row.getBoundingClientRect();
    const panel = nav.getBoundingClientRect();
    // Client sizes are unscaled, even while the panel opens with a transform.
    const scale = panel.height / nav.offsetHeight || 1;
    const start = panel.top + (nav.clientTop + 2) * scale;
    const end = start + (nav.clientHeight - 4) * scale;
    if (top < start) nav.scrollTop += (top - start) / scale;
    else if (bottom > end) nav.scrollTop += (bottom - end) / scale;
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
