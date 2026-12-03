import { House } from '@gravity-ui/icons';
import type { ReactNode, Ref } from 'react';
import { t } from '@/shared/lib/i18n';

export function WorkbenchTabs({
  picker,
  items,
  homeCurrent,
  onHome,
  homeRef,
}: {
  picker: ReactNode;
  items: ReactNode;
  homeCurrent: boolean;
  onHome: () => void;
  homeRef: Ref<HTMLButtonElement>;
}) {
  return (
    <div className="workbench-tabs">
      {picker}
      <nav
        className="workbench-tab-scroll"
        aria-label={t('workbench.openTabs')}
        aria-keyshortcuts="Control+Tab Control+Shift+Tab"
      >
        <button
          ref={homeRef}
          type="button"
          className="workbench-tab workbench-tab-home"
          aria-current={homeCurrent ? 'page' : undefined}
          onClick={onHome}
        >
          <House className="size-4" aria-hidden />
          {t('workbench.home')}
        </button>
        {items}
      </nav>
    </div>
  );
}
