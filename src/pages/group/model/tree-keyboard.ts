import { createRef } from 'yummies/mobx';

const rowSelector = '.group-tree-row';
const linkSelector = '.group-tree-link';

export class GroupTreeKeyboard {
  readonly root = createRef<HTMLElement>();

  connect(signal: AbortSignal) {
    window.addEventListener('keydown', this.onKeyDown, { signal });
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
      (target !== document.body && !root.contains(target)) ||
      target.isContentEditable ||
      target.closest('input, textarea, select, dialog, [role="dialog"]') ||
      document.querySelector('dialog:modal')
    ) {
      return;
    }

    const row = target.closest(rowSelector);
    let next: HTMLAnchorElement | null | undefined;

    if (key === 'ArrowUp' || key === 'ArrowDown') {
      const links = Array.from(
        root.querySelectorAll<HTMLAnchorElement>(linkSelector),
      ).filter((link) => !link.closest('[hidden]'));
      const current = row?.querySelector<HTMLAnchorElement>(linkSelector);
      const index = current ? links.indexOf(current) : -1;
      const offset = key === 'ArrowDown' ? 1 : -1;
      next =
        links[
          index < 0
            ? 0
            : Math.max(0, Math.min(links.length - 1, index + offset))
        ];
    } else if (row) {
      const toggle = row.querySelector<HTMLButtonElement>('.group-tree-toggle');
      const expanded = toggle?.getAttribute('aria-expanded') === 'true';
      const shouldExpand = key === 'ArrowRight';

      if (toggle && expanded !== shouldExpand) {
        event.preventDefault();
        toggle.click();
        return;
      }

      const destination =
        key === 'ArrowLeft'
          ? row.closest('.group-tree-branch')?.previousElementSibling
          : expanded
            ? row.nextElementSibling
            : undefined;
      next = destination?.querySelector<HTMLAnchorElement>(linkSelector);
    }

    if (!next) return;
    event.preventDefault();
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
}
