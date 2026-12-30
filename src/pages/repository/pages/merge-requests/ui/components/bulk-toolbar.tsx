import { useViewModel } from 'mobx-view-model-solid';
import { BulkEditor } from '@/features/manage-merge-request/bulk/ui';
import { t } from '@/shared/lib/i18n';
import { Pencil, Xmark } from '@/shared/lib/solid/icons';
import { MergeRequestsPageVM } from '../../model/vm';

export const BulkToolbar = () => {
  const page = useViewModel(MergeRequestsPageVM);
  const bulk = page.bulk;
  return (
    <div
      data-bulk-toolbar
      class="flex flex-wrap items-center gap-2 border-[var(--glass-border)] border-b bg-brand-tint px-3 py-2 text-xs"
    >
      <span
        class="me-auto inline-flex flex-wrap gap-1.5 font-semibold tabular-nums"
        role="status"
      >
        {t('mrBulk.selected', { count: bulk.rows.length })}
        {!!bulk.hiddenCount && (
          <span class="text-fg-muted" data-bulk-hidden>
            · {t('mrBulk.hidden', { count: bulk.hiddenCount })}
          </span>
        )}
      </span>
      <button
        type="button"
        class="gh-btn gh-btn-sm"
        data-bulk-loaded
        disabled={
          !bulk.visible.length ||
          bulk.visible.every((item) => bulk.checked(item.id))
        }
        onClick={bulk.selectVisible}
      >
        {t('mrBulk.selectPage', { count: bulk.visible.length })}
      </button>
      <button
        type="button"
        class="gh-btn gh-btn-sm"
        data-bulk-clear
        aria-label={t('mrBulk.clearSelection')}
        title={t('mrBulk.clearSelection')}
        disabled={!bulk.rows.length}
        onClick={bulk.clear}
      >
        <Xmark aria-hidden="true" />
      </button>
      <button
        type="button"
        class="gh-btn gh-btn-primary gh-btn-sm"
        data-bulk-edit
        disabled={!bulk.rows.length || !bulk.available}
        onClick={bulk.open}
      >
        <Pencil aria-hidden="true" />
        {t('mrBulk.change')}
      </button>
      {bulk.editing &&
        page.selectedProject &&
        page.globals.stores.settings.activeConnection && (
          <BulkEditor
            project={page.selectedProject!}
            connection={page.globals.stores.settings.activeConnection!}
            selected={bulk.rows}
            visibleIds={bulk.visibleIds}
            onRemove={bulk.remove}
            onClose={bulk.close}
          />
        )}
    </div>
  );
};
