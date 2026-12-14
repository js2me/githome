import { FolderTree, Layers, Magnifier, Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { t } from '@/shared/lib/i18n';
import type { WorkbenchPickerModel } from '../../model/picker';

export const MobilePicker = observer(function MobilePicker({
  model,
  count,
  children,
}: {
  model: WorkbenchPickerModel;
  count: number;
  children: ReactNode;
}) {
  const { showProjects, filter, setFilter, setShowProjects } = model;
  return (
    <>
      <div className="workspace-drawer-heading">
        <div role="group" aria-label={t('navigation.workspace')}>
          <button
            type="button"
            aria-pressed={!showProjects}
            onClick={() => setShowProjects(false)}
          >
            <Layers className="size-4" aria-hidden />
            {t('workbench.tabs')}
            <span className="workspace-drawer-count">{count}</span>
          </button>
          <button
            type="button"
            aria-pressed={showProjects}
            onClick={() => setShowProjects(true)}
          >
            <FolderTree className="size-4" aria-hidden />
            {t('home.projects')}
          </button>
        </div>
        <button
          type="button"
          aria-label={t('common.close')}
          onClick={model.closeAndFocus}
        >
          <Xmark className="size-5" aria-hidden />
        </button>
      </div>
      <div className="workspace-drawer-list" ref={model.list}>
        {children}
      </div>
      {(count > 1 || filter) && (
        <label className="workspace-drawer-search">
          <Magnifier className="size-4 shrink-0" aria-hidden />
          <input
            type="search"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-label={t('workbench.findTab')}
            placeholder={t('workbench.findTab')}
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault();
                model.openFirstMatch();
              }
            }}
          />
        </label>
      )}
    </>
  );
});
