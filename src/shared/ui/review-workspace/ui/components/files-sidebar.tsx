import { Files, Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { t } from '@/shared/lib/i18n';
import type { MrFilesPane } from '../../model/files-pane';
import type { MobileFilesPane } from '../../model/mobile-files-pane';
import { MrFilesResizer } from './files-resizer';

export const ReviewFilesSidebar = observer(
  ({
    mobileFiles,
    filesPane,
    count,
    filters,
    tree,
  }: {
    mobileFiles: MobileFilesPane;
    filesPane: MrFilesPane;
    count: number | null;
    filters: ReactNode;
    tree: ReactNode;
  }) => {
    const { isOpen } = mobileFiles;
    return (
      <aside
        className="mr-files-sidebar"
        aria-label={t('common.files')}
        onKeyDown={mobileFiles.onKeyDown}
      >
        <button
          ref={mobileFiles.trigger}
          type="button"
          className="mr-mobile-files"
          aria-expanded={isOpen}
          aria-controls="mr-files-pane"
          onClick={mobileFiles.open}
        >
          <Files className="size-4" aria-hidden />
          {t('common.files')}
          {count !== null && <span className="text-fg-muted">{count}</span>}
        </button>
        <button
          type="button"
          className="mr-mobile-files-backdrop"
          data-mobile-open={isOpen}
          aria-hidden="true"
          tabIndex={-1}
          onClick={mobileFiles.dismiss}
        />
        <div
          ref={filesPane.attachPanel}
          id="mr-files-pane"
          className="mr-files-inner"
          data-mobile-open={isOpen}
        >
          <div className="mr-files-filters">
            {filters}
            <button
              ref={isOpen ? mobileFiles.focusCloseButton : undefined}
              type="button"
              className="glass-control mr-mobile-files-close rounded-md p-2"
              aria-label={t('common.close')}
              onClick={mobileFiles.dismiss}
            >
              <Xmark className="size-4" aria-hidden />
            </button>
          </div>
          {tree}
        </div>
        <MrFilesResizer pane={filesPane} />
      </aside>
    );
  },
);
