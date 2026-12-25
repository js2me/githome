import type { JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement, type ElementRef } from '@/shared/lib/solid/dom';
import { House } from '@/shared/lib/solid/icons';
export function WorkbenchTabs(props: {
  picker: JSX.Element;
  items: JSX.Element;
  homeCurrent: boolean;
  currentPage?: string;
  onHome: () => void;
  homeRef: ElementRef<HTMLButtonElement>;
}) {
  return (
    <div class="workbench-tabs">
      {props.picker}
      <nav
        class="workbench-tab-scroll"
        aria-label={t('workbench.openTabs')}
        aria-keyshortcuts="Control+Tab Control+Shift+Tab"
      >
        <button
          ref={(element) => bindElement(element, () => props.homeRef)}
          type="button"
          class="workbench-tab workbench-tab-home"
          aria-current={props.homeCurrent ? 'page' : undefined}
          onClick={props.onHome}
        >
          <House className="size-4" aria-hidden="true" />
          {t('workbench.home')}
        </button>
        {props.currentPage && (
          <span class="workbench-tab px-3" aria-current="page">
            <span class="truncate">{props.currentPage}</span>
          </span>
        )}
        {props.items}
      </nav>
    </div>
  );
}
