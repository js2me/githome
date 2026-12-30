import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Funnel } from '@/shared/lib/solid/icons';
import { MergeRequestsPageVM } from '../../../model/vm';
import { FilterDialog } from './dialog';
import './filters.css';

export function FilterTrigger() {
  const model = useViewModel(MergeRequestsPageVM);
  const list = model.mrList;
  if (!list) return null;
  const [open, setOpen] = createSignal(false);
  const count = () => list.filterChips.length;
  return (
    <>
      <button
        class="gh-btn relative h-9 shrink-0 px-2.5 [@media(pointer:coarse)]:h-10"
        classList={{
          'text-[var(--glass-accent)] bg-[var(--glass-selected)]': !!count(),
        }}
        type="button"
        data-mr-filters
        aria-haspopup="dialog"
        aria-expanded={open()}
        title={t('mrFilters.heading')}
        aria-label={
          count()
            ? `${t('mrFilters.heading')} (${count()})`
            : t('mrFilters.heading')
        }
        onClick={() => setOpen(true)}
      >
        <Funnel aria-hidden="true" />
        <span class="@xl/mr:inline hidden">{t('mrFilters.filters')}</span>
        <Show when={count()}>
          <span class="mr-filter-count text-xs tabular-nums">{count()}</span>
        </Show>
      </button>
      <Show when={open()}>
        <FilterDialog onClose={() => setOpen(false)} />
      </Show>
    </>
  );
}
