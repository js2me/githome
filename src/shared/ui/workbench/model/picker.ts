import { actionBound, observable, reaction } from '@xmob/core';
import { viewportInfo } from 'mobx-web-api';
import { createRef } from 'yummies/mobx';
import { onAppBack } from '@/shared/lib/navigation/app-back';
import { appStorage } from '@/shared/lib/storage';
import { isMobileWorkbench } from './mobile-layout';
import { connectPickerSwipe } from './picker-swipe';

const mobileViewKey = appStorage.key<'tabs' | 'projects'>(
  'mobile-workspace-view',
  'tabs',
);
const rowSelector = '[data-workbench-row]';
const optionSelector = 'button[data-workbench-option]:not(:disabled)';

export class WorkbenchPickerModel {
  readonly root = createRef<HTMLElement>({
    onChange: (picker) => {
      document.documentElement.toggleAttribute(
        'data-mobile-picker',
        !!picker && this.isMobile,
      );
    },
  });
  readonly trigger = createRef<HTMLButtonElement>();
  readonly list = createRef<HTMLDivElement>();
  private focusOnOpen = false;
  readonly navigation = createRef<HTMLElement>({
    onChange: (nav) => {
      document.documentElement.toggleAttribute(
        'data-mobile-picker-open',
        !!nav && this.isMobile,
      );
      if (!nav || !this.focusOnOpen) return;
      this.focusOnOpen = false;
      this.focusCurrentTab(nav);
    },
  });
  @observable accessor expanded = false;
  @observable accessor showProjects = mobileViewKey.value === 'projects';
  @observable accessor filter = '';

  get isMobile() {
    return isMobileWorkbench();
  }

  get keyboardLayout() {
    if (
      !this.expanded ||
      !this.isMobile ||
      viewportInfo.scale !== 1 ||
      !viewportInfo.isKeyboardLikeOverlay
    )
      return undefined;
    // Mobile browsers can shrink just the visual viewport when the keyboard opens.
    const { height, offsetTop } = viewportInfo;
    return {
      top: 'auto',
      bottom: `${Math.max(0, window.innerHeight - height - offsetTop)}px`,
      'max-height': `calc(${height}px - var(--app-safe-top))`,
      'padding-block': '0',
    };
  }

  @actionBound setFilter(value: string) {
    this.filter = value;
    this.list.current?.scrollTo(0, 0);
  }

  @actionBound setShowProjects(value: boolean) {
    this.showProjects = value;
    this.list.current?.scrollTo(0, 0);
    try {
      mobileViewKey.value = value ? 'projects' : 'tabs';
    } catch {
      // Keep switching views even when storage is full.
    }
  }

  openFirstMatch() {
    if (this.filter.trim()) {
      this.list.current
        ?.querySelector<HTMLButtonElement>('[data-workbench-option="tab"]')
        ?.click();
    }
  }

  private readonly isMac = /Mac|iPad|iPhone/.test(navigator.platform);
  readonly keyShortcut = this.isMac ? 'Meta+Shift+E' : 'Control+Shift+E';
  readonly shortcutHint = this.isMac ? '⌘⇧E' : 'Ctrl+Shift+E';

  connect(count: () => number, signal: AbortSignal) {
    reaction(isMobileWorkbench, () => this.setExpanded(false), { signal });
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
        if (!this.expanded || document.querySelector('dialog:modal')) return;
        if (event.key === 'Escape' && this.filter) {
          event.preventDefault();
          this.setFilter('');
          return;
        }
        if (
          event.key === 'ArrowDown' ||
          event.key === 'ArrowUp' ||
          event.key === 'ArrowLeft' ||
          event.key === 'ArrowRight'
        ) {
          this.moveFocus(event, event.key);
          return;
        }
        if (
          event.key !== 'Escape' ||
          (!this.isMobile && document.querySelector('dialog[open]'))
        ) {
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
    const scroller = this.list.current ?? nav;
    const panel = scroller.getBoundingClientRect();
    // Client sizes are unscaled, even while the panel opens with a transform.
    const scale = panel.height / scroller.offsetHeight || 1;
    const start = panel.top + (scroller.clientTop + 2) * scale;
    const end =
      panel.top + (scroller.clientTop + scroller.clientHeight - 2) * scale;
    if (top < start) scroller.scrollTop += (top - start) / scale;
    else if (bottom > end) scroller.scrollTop += (bottom - end) / scale;
  }

  @actionBound finishTransition(panel: HTMLElement) {
    const root = this.root.current;
    if (root?.hasAttribute('data-workspace-swipe-x')) {
      // A hidden portrait sheet must return to its bottom origin without
      // starting another slide from the right edge.
      if (!this.expanded) panel.style.transition = 'none';
      root.removeAttribute('data-workspace-swipe-x');
      if (!this.expanded) {
        void panel.offsetWidth;
        panel.style.removeProperty('transition');
      }
    }
    // Keep the filtered sheet at its current height until it has slid away.
    if (!this.expanded) this.filter = '';
  }

  @actionBound setExpanded(expanded: boolean) {
    if (!expanded) this.focusOnOpen = false;
    // A reduced-motion or interrupted transition may not emit transitionend.
    if (expanded && !this.expanded) this.filter = '';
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
