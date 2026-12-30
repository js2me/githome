import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Xmark } from '@/shared/lib/solid/icons';
import { BulkEditorVM } from '../../model/vm';

export function BulkRows() {
  const model = useViewModel(BulkEditorVM);
  return (
    <section class="bulk-list">
      <h3 class="mb-2 font-semibold text-sm">
        {t('mrBulk.selected', { count: model.rows.length })}
      </h3>
      <ul class="grid min-w-0 gap-2">
        <For each={model.rows}>
          {(row) => (
            <li data-bulk-iid={row.item.iid} data-bulk-status={row.status}>
              <div class="flex min-w-0 items-start gap-2">
                <span class="shrink-0 font-mono text-fg-muted">
                  !{row.item.iid}
                </span>
                <strong class="min-w-0 flex-1 font-semibold">
                  {row.item.title}
                </strong>
                {model.queue.phase === 'edit' && (
                  <button
                    class="gh-btn gh-btn-sm"
                    type="button"
                    aria-label={t('mrBulk.exclude', { iid: row.item.iid })}
                    onClick={() => model.payload.onRemove(row.item.id)}
                  >
                    <Xmark aria-hidden="true" />
                  </button>
                )}
              </div>
              {!model.payload.visibleIds.has(row.item.id) && (
                <p data-bulk-hidden class="text-fg-muted text-xs">
                  {t('mrBulk.hiddenRow')}
                </p>
              )}
              <For each={row.plan?.lines}>
                {(line) => <p class="text-fg-muted">{line}</p>}
              </For>
              {model.queue.phase !== 'edit' && (
                <p class="bulk-status">{t(`mrBulk.${row.status}`)}</p>
              )}
            </li>
          )}
        </For>
      </ul>
    </section>
  );
}
