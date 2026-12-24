import type { JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { Files, Xmark } from '@/shared/lib/solid/icons';
import type { MrFilesPane } from '../../model/files-pane';
import type { MobileFilesPane } from '../../model/mobile-files-pane';
import { MrFilesResizer } from './files-resizer';
export const ReviewFilesSidebar = (_props: {
  mobileFiles: MobileFilesPane;
  filesPane: MrFilesPane;
  count: number | null;
  filters: JSX.Element;
  tree: JSX.Element;
}) => {
  return (
    <aside
      class="mr-files-sidebar"
      aria-label={t('common.files')}
      onKeyDown={_props.mobileFiles.onKeyDown}
    >
      <button
        ref={(element) =>
          bindElement(element, () => _props.mobileFiles.trigger)
        }
        type="button"
        class="mr-mobile-files"
        aria-expanded={_props.mobileFiles.isOpen}
        aria-controls="mr-files-pane"
        onClick={_props.mobileFiles.open}
      >
        <Files className="size-4" aria-hidden="true" />
        {t('common.files')}
        {_props.count !== null && (
          <span class="text-fg-muted">{_props.count}</span>
        )}
      </button>
      <button
        type="button"
        class="mr-mobile-files-backdrop"
        data-mobile-open={_props.mobileFiles.isOpen}
        aria-hidden="true"
        tabIndex={-1}
        onClick={_props.mobileFiles.dismiss}
      />
      <div
        ref={(element) =>
          bindElement(element, () => _props.filesPane.attachPanel)
        }
        id="mr-files-pane"
        class="mr-files-inner"
        data-mobile-open={_props.mobileFiles.isOpen}
      >
        <div class="mr-files-filters">
          {_props.filters}
          <button
            ref={(element) =>
              bindElement(element, () =>
                _props.mobileFiles.isOpen
                  ? _props.mobileFiles.focusCloseButton
                  : undefined,
              )
            }
            type="button"
            class="glass-control mr-mobile-files-close rounded-md p-2"
            aria-label={t('common.close')}
            onClick={_props.mobileFiles.dismiss}
          >
            <Xmark className="size-4" aria-hidden="true" />
          </button>
        </div>
        {_props.tree}
      </div>
      <MrFilesResizer pane={_props.filesPane} />
    </aside>
  );
};
