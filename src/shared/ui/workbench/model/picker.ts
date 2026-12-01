import { actionBound, observable, reaction } from 'mobx';
import { createRef } from 'yummies/mobx';

const rowSelector = '[data-workbench-row]';
const tabSelector = 'button[data-workbench-tab-option]:not(:disabled)';

export class WorkbenchPickerModel {
  readonly root = createRef<HTMLElement>();
  readonly trigger = createRef<HTMLButtonElement>();
  private focusOnOpen = false;
  readonly navigation = createRef<HTMLElement>({
    onChange: (nav) => {
      if (!nav || !this.focusOnOpen) return;
      this.focusOnOpen = false;
      this.focusCurrentTab(nav);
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
          !document.querySelector('dialog:modal')
        ) {
          event.preventDefault();
          if (event.repeat) return;
          if (this.expanded) this.closeAndFocus();
          else this.openAndFocus();
          return;
        }
        if (!this.expanded) return;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          this.moveTabFocus(event, event.key === 'ArrowDown' ? 1 : -1);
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

  private moveTabFocus(event: KeyboardEvent, direction: 1 | -1) {
    const nav = this.navigation.current;
    const active = document.activeElement;
    if (
      !nav ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      active?.closest('input, textarea, select') ||
      (active instanceof HTMLElement && active.isContentEditable) ||
      document.querySelector('dialog:modal')
    )
      return;

    const tabs = this.visibleTabs(nav);
    if (!tabs.length) return;
    const focusedRow = active?.closest(rowSelector);
    const focusedIndex = tabs.findIndex(
      (tab) => tab.parentElement === focusedRow,
    );
    const index =
      focusedIndex >= 0
        ? focusedIndex
        : tabs.findIndex((tab) => tab.getAttribute('aria-current') === 'page');
    const next =
      index < 0
        ? direction === 1
          ? 0
          : tabs.length - 1
        : Math.min(tabs.length - 1, Math.max(0, index + direction));
    event.preventDefault();
    this.focusTab(nav, tabs[next]);
  }

  private visibleTabs(nav: HTMLElement) {
    return [...nav.querySelectorAll<HTMLButtonElement>(tabSelector)].filter(
      (tab) => tab.getClientRects().length > 0,
    );
  }

  private focusCurrentTab(nav: HTMLElement) {
    const tabs = this.visibleTabs(nav);
    this.focusTab(
      nav,
      tabs.find((tab) => tab.getAttribute('aria-current') === 'page') ??
        tabs[0],
    );
  }

  private focusTab(nav: HTMLElement, tab?: HTMLButtonElement) {
    (tab ?? nav).focus({ preventScroll: true });
    const row = tab?.parentElement;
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

  @actionBound openAndFocus() {
    const nav = this.navigation.current;
    if (nav) this.focusCurrentTab(nav);
    else {
      this.focusOnOpen = true;
      this.setExpanded(true);
    }
  }

  @actionBound closeAndFocus() {
    this.setExpanded(false);
    this.trigger.current?.focus({ preventScroll: true });
  }
}
