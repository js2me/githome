import { createRef } from 'yummies/mobx';

const rowSelector =
  '[data-mr-list-rows] > li > button, [data-mr-list-rows] [data-bulk-select]';
const filterSelector = 'button[data-mr-list-filter]';

export class MrListKeyboard {
  readonly root = createRef<HTMLElement>();

  connect(target: Window, signal: AbortSignal) {
    target.addEventListener('keydown', this.onKeyDown, { signal });
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    const { key, target } = event;
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    const root = this.root.current;
    if (
      (!horizontal && key !== 'ArrowUp' && key !== 'ArrowDown') ||
      !root ||
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      !(target instanceof HTMLElement) ||
      (target !== document.body && !root.contains(target)) ||
      target.isContentEditable ||
      target.closest(
        'input:not([data-bulk-select]), textarea, select, [role="textbox"], [role="combobox"], [aria-haspopup], dialog, [role="dialog"]',
      ) ||
      document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')
    )
      return;

    if (horizontal) {
      const filters = [
        ...root.querySelectorAll<HTMLButtonElement>(filterSelector),
      ];
      const current = filters.findIndex(
        (button) => button.getAttribute('aria-pressed') === 'true',
      );
      if (current < 0) return;
      const step = key === 'ArrowLeft' ? -1 : 1;
      const button =
        filters[(current + step + filters.length) % filters.length];
      event.preventDefault();
      button.focus();
      button.click();
      return;
    }

    const rows = [...root.querySelectorAll<HTMLElement>(rowSelector)];
    if (!rows.length) return;
    const current = rows.findIndex((row) => row.contains(target));
    const step = key === 'ArrowUp' ? -1 : 1;
    const next =
      current < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, current + step));
    event.preventDefault();
    rows[next].focus({ preventScroll: true });
    rows[next].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
}
