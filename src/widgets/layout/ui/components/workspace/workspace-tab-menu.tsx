import { Folder, Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { createPortal } from 'react-dom';
import { t } from '@/shared/lib/i18n';
import type { WorkspaceTabsVM } from '../../../model/workspace/workspace-tabs';

export const WorkspaceTabMenu = observer(
  ({ model }: { model: WorkspaceTabsVM }) => {
    const { tabMenu } = model;
    if (!tabMenu.context) return null;

    return createPortal(
      <div
        ref={tabMenu.attach}
        className="glass-overlay workbench-tab-menu"
        role="menu"
        aria-label={t('workbench.tabActions')}
        onKeyDown={tabMenu.onKeyDown}
        onContextMenu={(event) => event.preventDefault()}
      >
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          disabled={tabMenu.context.tab.kind === 'page'}
          onClick={model.openTabRepository}
        >
          <Folder className="size-4 shrink-0" aria-hidden />
          {t('workbench.openTabRepository')}
        </button>
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          disabled={model.items.length < 2}
          onClick={model.closeOtherTabs}
        >
          <Xmark className="size-4 shrink-0" aria-hidden />
          {t('workbench.closeOtherTabs')}
        </button>
      </div>,
      document.body,
    );
  },
);
