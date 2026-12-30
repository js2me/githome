import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { MergeRequestDetailVM } from '../../../model/merge-request-detail';

export const PushComparisonDialog = () => {
  const picker = useViewModel(MergeRequestDetailVM).comparisonPicker;
  return (
    <GlassDialog
      ref={picker.dialog}
      className="gh-dialog w-[30rem]"
      aria-labelledby="mr-compare-title"
      data-push-dialog
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          picker.apply();
        }}
      >
        <header class="gh-dialog-head">
          <h2 class="gh-dialog-title" id="mr-compare-title">
            {t('reviewCompare.title')}
          </h2>
        </header>
        <div class="gh-dialog-body grid min-w-0 gap-4">
          <For each={['from', 'to'] as const}>
            {(side) => (
              <label class="gh-field min-w-0">
                {t(side === 'from' ? 'reviewCompare.from' : 'reviewCompare.to')}
                <select
                  class="gh-input w-full min-w-0"
                  data-compare-side={side}
                  onChange={(event) =>
                    (side === 'from' ? picker.setFrom : picker.setTo)(
                      Number(event.currentTarget.value),
                    )
                  }
                >
                  <For each={picker.options}>
                    {(item) => (
                      <option
                        value={item.id}
                        selected={picker[side] === item.id}
                      >
                        {item.label}
                      </option>
                    )}
                  </For>
                </select>
              </label>
            )}
          </For>
          <p class="gh-hint" role="status">
            {t(
              picker.canCompare
                ? 'reviewCompare.explain'
                : 'reviewCompare.pickTwo',
            )}
          </p>
        </div>
        <footer class="gh-dialog-foot">
          <button
            type="button"
            class="gh-btn"
            onClick={() => picker.dialog.current?.close()}
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            class="gh-btn gh-btn-primary"
            disabled={!picker.canCompare}
          >
            {t('reviewCompare.submit')}
          </button>
        </footer>
      </form>
    </GlassDialog>
  );
};
