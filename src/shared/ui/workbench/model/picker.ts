import { actionBound, observable, reaction } from 'mobx';
import { createRef } from 'yummies/mobx';
import { onAppBack } from '@/shared/lib/navigation/app-back';
import { connectPickerSwipe, mobileWorkspacePickerQuery } from './picker-swipe';

const rowSelector = '[data-workbench-row]';
const optionSelector = 'button[data-workbench-option]:not(:disabled)';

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
  private readonly mobileLayout = window.matchMedia(mobileWorkspacePickerQuery);
  @observable accessor isMobile = this.mobileLayout.matches;

  private readonly isMac = /Mac|iPad|iPhone/.test(navigator.platform);
  readonly keyShortcut = this.isMac ? 'Meta+Shift+E' : 'Control+Shift+E';
  readonly shortcutHint = this.isMac ? '⌘⇧E' : 'Ctrl+Shift+E';

  connect(count: () => number, signal: AbortSignal) {
    this.mobileLayout.addEventListener('change', this.updateLayout, { signal });
    connectPickerSwipe(
      {
        root: () => this.root.current,
        isMobile: () => this.isMobile,
        isOpen: () => this.expanded,
        open: this.openAndFocus,
        close: this.closeAndFocus,
      },
      signal,
    );
    onAppBack(() => {
      if (!this.isMobile || !this.expanded) return false;
      this.closeAndFocus();
      return true;
    }, signal);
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
        if (
          event.key === 'ArrowDown' ||
          event.key === 'ArrowUp' ||
          event.key === 'ArrowLeft' ||
          event.key === 'ArrowRight'
        ) {
          this.moveFocus(event, event.key);
          return;
        }
        if (event.key !== 'Escape' || document.querySelector('dialog[open]')) {
          return;
        }
        if (
          this.isMobile ||
          this.root.current?.contains(document.activeElement)
        ) {
          event.preventDefault();
          this.closeAndFocus();
        } else this.setExpanded(false);
      },
      { signal },
    );
  }

  @actionBound private updateLayout(event: MediaQueryListEvent) {
    this.isMobile = event.matches;
    this.setExpanded(false);
  }

  private moveFocus(
    event: KeyboardEvent,
    key: 'ArrowDown' | 'ArrowUp' | 'ArrowLeft' | 'ArrowRight',
  ) {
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

    const row = active?.closest(rowSelector);
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      if (row && nav.contains(row)) this.moveBranchFocus(event, nav, row, key);
      return;
    }

    const options = this.visibleOptions(nav);
    if (!options.length) return;
    const focusedIndex = options.findIndex(
      (option) => option.parentElement === row,
    );
    const index =
      focusedIndex >= 0
        ? focusedIndex
        : options.findIndex(
            (option) => option.getAttribute('aria-current') === 'page',
          );
    const last = options.length - 1;
    const down = key === 'ArrowDown';
    const next = index < 0 ? (down ? 0 : last) : index + (down ? 1 : -1);
    event.preventDefault();
    this.focusOption(nav, options[Math.max(0, Math.min(last, next))]);
  }

  private moveBranchFocus(
    event: KeyboardEvent,
    nav: HTMLElement,
    row: Element,
    key: 'ArrowLeft' | 'ArrowRight',
  ) {
    const toggle = row.querySelector<HTMLButtonElement>(
      'button[aria-expanded][aria-controls]',
    );
    const expanded = toggle?.getAttribute('aria-expanded') === 'true';
    const right = key === 'ArrowRight';

    if (toggle && expanded !== right) {
      event.preventDefault();
      this.focusOption(
        nav,
        row.querySelector<HTMLButtonElement>(optionSelector),
      );
      toggle.click();
      return;
    }

    const destination = right
      ? expanded
        ? row.nextElementSibling
        : null
      : row.closest('li')?.parentElement?.previousElementSibling;
    const next = destination?.querySelector<HTMLButtonElement>(optionSelector);
    if (!next) return;
    event.preventDefault();
    this.focusOption(nav, next);
  }

  private visibleOptions(nav: HTMLElement) {
    return [...nav.querySelectorAll<HTMLButtonElement>(optionSelector)].filter(
      (option) => option.getClientRects().length > 0,
    );
  }

  private focusCurrentTab(nav: HTMLElement) {
    const options = this.visibleOptions(nav);
    this.focusOption(
      nav,
      options.find(
        (option) => option.getAttribute('aria-current') === 'page',
      ) ??
        options.find((option) => option.dataset.workbenchOption === 'tab') ??
        options[0],
    );
  }

  private focusOption(nav: HTMLElement, option?: HTMLButtonElement | null) {
    (option ?? nav).focus({ preventScroll: true });
    const row = option?.parentElement;
    if (!row) return;

    const { top, bottom } = row.getBoundingClientRect();
    const panel = nav.getBoundingClientRect();
    // Client sizes are unscaled, even while the panel opens with a transform.
    const scale = panel.height / nav.offsetHeight || 1;
    const heading = this.isMobile
      ? nav.querySelector<HTMLElement>('.workspace-drawer-heading')
      : null;
    const start =
      panel.top + (nav.clientTop + (heading?.offsetHeight ?? 0) + 2) * scale;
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
