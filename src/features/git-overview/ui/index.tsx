import { withViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { GitOverviewVM } from '../model/vm';
import { CheckoutRow } from './components/checkout-row';
import { CopyPicker } from './components/copy-picker';

const control =
  'glass-control rounded-md px-3 py-1.5 text-xs disabled:opacity-50';
export const GitOverview = withViewModel(
  GitOverviewVM,
  ({ model }) =>
    model.available && (
      <>
        <button
          type="button"
          class="glass-control rounded-md px-2 py-1.5 text-xs"
          onClick={model.open}
        >
          {t('sync.title')}
        </button>
        <GlassDialog
          ref={model.dialog}
          onClose={model.close}
          className="max-h-[90dvh] w-[min(960px,95vw)] overflow-y-auto p-5"
          aria-label={t('sync.title')}
        >
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-semibold text-lg">
              {t('sync.title')} · {model.rows.length}
            </h2>
            {model.picker.available && (
              <button
                type="button"
                class={control}
                disabled={model.busy || model.picker.busy}
                onClick={model.picker.pick}
              >
                {t('sync.pick')}
              </button>
            )}
            <button type="button" class={control} onClick={model.close}>
              {t('common.close')}
            </button>
          </div>
          <p class="my-2 text-fg-muted text-xs">{t('sync.hint')}</p>
          <CopyPicker />
          <fieldset
            disabled={model.picker.busy || !!model.picker.matches.length}
            class="min-w-0"
          >
            <div class="flex flex-wrap items-center gap-2 py-2 text-xs">
              <input
                type="search"
                class="glass-input min-w-0 flex-1 rounded-md px-2 py-1.5"
                value={model.filter}
                placeholder={t('sync.search')}
                aria-label={t('sync.search')}
                onInput={(event) => {
                  model.filter = event.currentTarget.value;
                }}
              />
              <label class="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={model.incomingOnly}
                  onChange={(event) => {
                    model.incomingOnly = event.currentTarget.checked;
                  }}
                />
                {t('sync.incoming')}
              </label>
              <button
                type="button"
                class={control}
                disabled={model.busy}
                onClick={() => void model.run()}
              >
                {t('sync.scan')}
              </button>
              <button
                type="button"
                class={control}
                disabled={model.busy || !model.visible.length}
                onClick={() =>
                  void model.run(
                    model.chosen.length ? model.chosen : model.visible,
                  )
                }
              >
                {t('sync.fetch')} ·{' '}
                {model.chosen.length || model.visible.length}
              </button>
              {!model.busy && model.updatable.length > 1 && (
                <button
                  type="button"
                  class={control}
                  onClick={model.reviewBatch}
                >
                  {t('sync.pull')} · {model.updatable.length}
                </button>
              )}
              {!model.busy && model.visible.length > 0 && (
                <CopyButton
                  className={`${control} inline-flex items-center gap-1`}
                  value={model.context}
                  label={
                    t('sync.copy') +
                    ' · ' +
                    (model.chosen.length || model.visible.length)
                  }
                />
              )}
            </div>
            <Show when={model.batch.length > 0}>
              <section class="my-2 rounded-md border border-[var(--glass-border)] p-3 text-xs">
                <strong>
                  {t('sync.pull')} · {model.batch.length}?
                </strong>
                <ul class="my-2 max-h-48 overflow-y-auto font-mono">
                  <For each={model.batch}>
                    {(row) => (
                      <li class="break-all">
                        {row.entry.path} · {row.snapshot?.checkout.branch} →{' '}
                        {row.snapshot?.upstream?.sha.slice(0, 10)}
                      </li>
                    )}
                  </For>
                </ul>
                <button
                  type="button"
                  class={control}
                  onClick={model.clearBatch}
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  class={control}
                  onClick={() => void model.run(model.batch, 'pull')}
                >
                  {t('sync.confirm')}
                </button>
              </section>
            </Show>
            {model.busy && <p role="status">{t('common.loading')}</p>}
            {model.error && <p role="alert">{model.error}</p>}
            {!model.busy && !model.rows.length && !model.error && (
              <p class="py-5 text-sm">{t('sync.empty')}</p>
            )}
            {!model.busy && !!model.rows.length && !model.visible.length && (
              <p class="py-5 text-sm">{t('workbench.noMatchingProjects')}</p>
            )}
            <For each={model.visible}>{(row) => <CheckoutRow row={row} />}</For>
          </fieldset>
        </GlassDialog>
      </>
    ),
);
