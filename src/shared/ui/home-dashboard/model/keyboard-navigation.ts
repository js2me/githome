import { createRef } from 'yummies/mobx';
import { VM } from '@/shared/lib/view-models/vm';

const rowSelectors = {
  requests: '.home-request-open',
  projects: '.home-project-row',
};
type Column = keyof typeof rowSelectors;

const homeTrigger =
  '.workbench-tab-home[aria-current="page"], .workbench-brand';

export class HomeDashboardKeyboardVM extends VM {
  readonly root = createRef<HTMLDivElement>();
  private readonly lastRows: Partial<Record<Column, HTMLButtonElement>> = {};

  willMount() {
    window.addEventListener('keydown', this.onKeyDown, {
      signal: this.unmountSignal,
    });
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    const { key, target } = event;
    const root = this.root.current;
    if (
      (key !== 'ArrowUp' &&
        key !== 'ArrowDown' &&
        key !== 'ArrowLeft' &&
        key !== 'ArrowRight') ||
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
        !target.closest(homeTrigger)) ||
      target.isContentEditable ||
      target.closest(
        'input, textarea, select, dialog, .home-directory-navigation, [role="combobox"], [role="dialog"]',
      ) ||
      document.querySelector('dialog:modal')
    ) {
      return;
    }

    const column: Column =
      target.closest('.home-projects') ||
      !root.querySelector('.home-review')?.getClientRects().length
        ? 'projects'
        : 'requests';
    const activeRow =
      target
        .closest('.home-request-row')
        ?.querySelector<HTMLButtonElement>(rowSelectors.requests) ??
      target
        .closest('.home-project')
        ?.querySelector<HTMLButtonElement>(rowSelectors.projects);
    const destination =
      key === 'ArrowLeft'
        ? 'requests'
        : key === 'ArrowRight'
          ? 'projects'
          : column;
    const isHorizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    if (isHorizontal && destination === column) return;

    const rows = Array.from(
      root.querySelectorAll<HTMLButtonElement>(rowSelectors[destination]),
    );
    if (!rows[0]?.getClientRects().length) return;

    const selected = isHorizontal ? this.lastRows[destination] : activeRow;
    const index = selected ? rows.indexOf(selected) : -1;
    const offset = isHorizontal ? 0 : key === 'ArrowDown' ? 1 : -1;
    const next =
      rows[
        index < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, index + offset))
      ];

    event.preventDefault();
    if (activeRow) this.lastRows[column] = activeRow;
    this.lastRows[destination] = next;
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
}
