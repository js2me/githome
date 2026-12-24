import { Portal } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { Folder, Xmark } from '@/shared/lib/solid/icons';
import type { WorkspaceTabsVM } from '../../../model/workspace/workspace-tabs';
export const WorkspaceTabMenu = ({ model }: { model: WorkspaceTabsVM }) => {
  return (
    <>
      {(() => {
        if (!model.tabMenu.context) return null;
        return (
          <Portal mount={document.body}>
            {
              <div
                ref={(element) =>
                  bindElement(element, () => model.tabMenu.attach)
                }
                class="glass-overlay workbench-tab-menu"
                role="menu"
                aria-label={t('workbench.tabActions')}
                onKeyDown={model.tabMenu.onKeyDown}
                onContextMenu={(event) => event.preventDefault()}
              >
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  disabled={model.tabMenu.context.tab.kind === 'page'}
                  onClick={model.openTabRepository}
                >
                  <Folder className="size-4 shrink-0" aria-hidden="true" />
                  {t('workbench.openTabRepository')}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  disabled={model.items.length < 2}
                  onClick={model.closeOtherTabs}
                >
                  <Xmark className="size-4 shrink-0" aria-hidden="true" />
                  {t('workbench.closeOtherTabs')}
                </button>
              </div>
            }
          </Portal>
        );
      })()}
    </>
  );
};
