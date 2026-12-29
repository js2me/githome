import { withPropsViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { SchedulesVM } from '../model/vm';
import { ScheduleForm } from './components/form';

const button = 'glass-control rounded-md px-3 py-1.5 text-xs';
export const PipelineSchedules = withPropsViewModel(
  SchedulesVM,
  ({ model }) => (
    <>
      <button
        type="button"
        class="glass-control min-h-9 rounded-lg px-3 text-sm"
        onClick={model.open}
      >
        {t('schedule.title')}
      </button>
      <GlassDialog
        ref={model.dialog}
        aria-label={t('schedule.title')}
        className="max-h-[85dvh] w-[min(95vw,740px)] overflow-y-auto p-5"
        onClose={model.reset}
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="font-semibold text-lg">{t('schedule.title')}</h2>
          {!model.editing && (
            <button
              type="button"
              class={button}
              disabled={model.busy}
              onClick={() => {
                model.reset();
                model.editing = 'new';
              }}
            >
              {t('schedule.new')}
            </button>
          )}
          <button
            type="button"
            class={button}
            onClick={() => model.dialog.current?.close()}
          >
            {t('common.close')}
          </button>
        </div>
        {model.busy && <p role="status">{t('common.loading')}</p>}
        {model.success && (
          <p class="my-2 text-sm" role="status">
            {t('schedule.done')}
          </p>
        )}
        {model.error && (
          <p class="my-2 break-all text-sm" role="alert">
            {model.error}
          </p>
        )}
        <Show
          when={model.editing}
          keyed
          fallback={
            <fieldset disabled={model.busy} class="mt-3 grid gap-2">
              {!model.busy && !model.error && !model.schedules.length && (
                <p>{t('schedule.empty')}</p>
              )}
              <For each={model.schedules}>
                {(item) => (
                  <article class="grid gap-2 border-[var(--glass-border)] border-t py-3 text-xs">
                    <strong class="break-all text-sm">
                      #{item.id} · {item.description} ·{' '}
                      {t(item.active ? 'environments.active' : 'home.inactive')}
                    </strong>
                    <p class="break-all font-mono">
                      {item.ref} · {item.cron} · {item.cron_timezone}{' '}
                      {item.owner && ` · @${item.owner.username}`}
                    </p>
                    {item.active && item.next_run_at && (
                      <p>
                        {t('schedule.next')} ·{' '}
                        {new Date(item.next_run_at).toLocaleString(getLocale())}
                      </p>
                    )}
                    <div class="flex flex-wrap gap-2">
                      <button
                        class={button}
                        type="button"
                        onClick={() => {
                          model.reset();
                          model.editing = item;
                        }}
                      >
                        {t('management.edit')}
                      </button>
                      <For each={['play', 'take_ownership', 'delete'] as const}>
                        {(kind) => (
                          <button
                            class={button}
                            type="button"
                            onClick={() => {
                              model.reset();
                              model.pending = { kind, id: item.id };
                            }}
                          >
                            {t(
                              kind === 'play'
                                ? 'pipelines.runPipeline'
                                : kind === 'delete'
                                  ? 'management.delete'
                                  : 'schedule.take',
                            )}
                          </button>
                        )}
                      </For>
                    </div>
                    <Show when={model.pending?.id === item.id && model.pending}>
                      {(pending) => (
                        <div class="flex flex-wrap items-center gap-2">
                          <strong>
                            {t(
                              pending().kind === 'delete'
                                ? 'schedule.remove'
                                : pending().kind === 'play'
                                  ? 'pipelines.runPipeline'
                                  : 'schedule.take',
                            )}{' '}
                            #{item.id}?
                          </strong>
                          <button
                            type="button"
                            class={button}
                            onClick={model.reset}
                          >
                            {t('common.cancel')}
                          </button>
                          <button
                            type="button"
                            class={button}
                            onClick={() => void model.execute(pending())}
                          >
                            {t('sync.confirm')}
                          </button>
                        </div>
                      )}
                    </Show>
                  </article>
                )}
              </For>
            </fieldset>
          }
        >
          {(item) => (
            <ScheduleForm schedule={item === 'new' ? undefined : item} />
          )}
        </Show>
      </GlassDialog>
    </>
  ),
);
