import type { JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { FolderTree, Layers, Magnifier, Xmark } from '@/shared/lib/solid/icons';
import type { WorkbenchPickerModel } from '../../model/picker';
export const MobilePicker = function MobilePicker(_props: {
  model: WorkbenchPickerModel;
  count: number;
  children: JSX.Element;
}) {
  const model = _props.model;
  return (
    <>
      <div class="workspace-drawer-heading">
        <div role="group" aria-label={t('navigation.workspace')}>
          <button
            type="button"
            aria-pressed={!model.showProjects}
            onClick={() => model.setShowProjects(false)}
          >
            <Layers className="size-4" aria-hidden="true" />
            {t('workbench.tabs')}
            <span class="workspace-drawer-count">{_props.count}</span>
          </button>
          <button
            type="button"
            aria-pressed={model.showProjects}
            onClick={() => model.setShowProjects(true)}
          >
            <FolderTree className="size-4" aria-hidden="true" />
            {t('home.projects')}
          </button>
        </div>
        <button
          type="button"
          aria-label={t('common.close')}
          onClick={model.closeAndFocus}
        >
          <Xmark className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div
        class="workspace-drawer-list"
        ref={(element) => bindElement(element, () => model.list)}
      >
        {_props.children}
      </div>
      {(_props.count > 1 || model.filter) && (
        <label class="workspace-drawer-search">
          <Magnifier className="size-4 shrink-0" aria-hidden="true" />
          <input
            type="search"
            autocomplete="off"
            autoCapitalize="none"
            spellcheck={false}
            aria-label={t('workbench.findTab')}
            placeholder={t('workbench.findTab')}
            value={model.filter}
            onInput={(event) => model.setFilter(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.isComposing) {
                event.preventDefault();
                model.openFirstMatch();
              }
            }}
          />
        </label>
      )}
    </>
  );
};
