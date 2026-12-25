import type { JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { Files, Xmark } from '@/shared/lib/solid/icons';
import type { MrFilesPane } from '../../model/files-pane';
import type { MobileFilesPane } from '../../model/mobile-files-pane';
import { MrFilesResizer } from './files-resizer';
export const ReviewFilesSidebar = (props: {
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
      onKeyDown={props.mobileFiles.onKeyDown}
    >
      <button
        ref={(element) => bindElement(element, () => props.mobileFiles.trigger)}
        type="button"
        class="mr-mobile-files"
        aria-expanded={props.mobileFiles.isOpen}
        aria-controls="mr-files-pane"
        onClick={props.mobileFiles.open}
      >
        <Files className="size-4" aria-hidden="true" />
        {t('common.files')}
        {props.count !== null && (
          <span class="text-fg-muted">{props.count}</span>
        )}
      </button>
      <button
        type="button"
        class="mr-mobile-files-backdrop"
        data-mobile-open={props.mobileFiles.isOpen}
        aria-hidden="true"
        tabIndex={-1}
        onClick={props.mobileFiles.dismiss}
      />
      <div
        ref={(element) =>
          bindElement(element, () => props.filesPane.attachPanel)
        }
        id="mr-files-pane"
        class="mr-files-inner"
        data-mobile-open={props.mobileFiles.isOpen}
      >
        <div class="mr-files-filters">
          {props.filters}
          <button
            ref={(element) =>
              bindElement(element, () =>
                props.mobileFiles.isOpen
                  ? props.mobileFiles.focusCloseButton
                  : undefined,
              )
            }
            type="button"
            class="glass-control mr-mobile-files-close rounded-md p-2"
            aria-label={t('common.close')}
            onClick={props.mobileFiles.dismiss}
          >
            <Xmark className="size-4" aria-hidden="true" />
          </button>
        </div>
        {props.tree}
      </div>
      <MrFilesResizer pane={props.filesPane} />
    </aside>
  );
};
