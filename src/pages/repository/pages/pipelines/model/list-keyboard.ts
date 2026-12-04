import { createRef } from 'yummies/mobx';

const rowSelector = '.pipeline-run';
const buttonSelector = '.pipeline-open';
const pageTrigger =
  '.workbench-sections button[aria-current="page"], .workbench-tab-target[aria-current="page"]:not([aria-expanded="true"])';

export class PipelineListKeyboard {
  readonly root = createRef<HTMLElement>();

  connect(signal: AbortSignal) {
    window.addEventListener('keydown', this.onKeyDown, { signal });
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    const { key, target } = event;
    const root = this.root.current;
    if (
      (key !== 'ArrowUp' && key !== 'ArrowDown') ||
      !root ||
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      !(target instanceof HTMLElement) ||
      (target !== document.body &&
        !root.contains(target) &&
        !target.closest(pageTrigger)) ||
      target.isContentEditable ||
      target.closest(
        'input, textarea, select, [role="combobox"], [role="listbox"], dialog, [role="dialog"]',
      ) ||
      document.querySelector('dialog:modal, [role="dialog"][aria-modal="true"]')
    ) {
      return;
    }

    const rows = [...root.querySelectorAll<HTMLButtonElement>(buttonSelector)];
    const current = target
      .closest(rowSelector)
      ?.querySelector<HTMLButtonElement>(buttonSelector);
    const index = current ? rows.indexOf(current) : -1;
    const step = key === 'ArrowDown' ? 1 : -1;
    const next =
      rows[
        index < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, index + step))
      ];
    if (!next) return;

    event.preventDefault();
    next.focus({ preventScroll: true });
    next
      .closest(rowSelector)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
}
