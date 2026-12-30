import { withPropsViewModel } from 'mobx-view-model-solid';
import { createEffect, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  Calendar,
  Check,
  Magnifier,
  Plus,
  Xmark,
} from '@/shared/lib/solid/icons';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog/ui';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { SchedulesVM } from '../model/vm';
import { ScheduleConfirm } from './components/confirm';
import { ScheduleForm } from './components/form';
import { ScheduleRow } from './components/row';
import './schedules.css';

export const PipelineSchedules = withPropsViewModel(
  SchedulesVM,
  ({ model }) => {
    let restore: string | undefined;
    createEffect(() => {
      const item = model.editing;
      if (item) {
        restore =
          item === 'new'
            ? '.schedule-tools button'
            : `[data-edit-schedule="${item.id}"]`;
        return;
      }
      if (model.busy) return;
      const selector = restore;
      restore = undefined;
      queueMicrotask(() => {
        const dialog = model.dialog.current;
        if (!dialog?.open || document.activeElement !== document.body) return;
        const trigger = selector
          ? dialog.querySelector<HTMLElement>(selector)
          : null;
        (
          trigger ??
          dialog.querySelector<HTMLElement>(
            '.schedule-list [role=alert] + button',
          ) ??
          dialog.querySelector<HTMLElement>('.schedule-tools button:enabled') ??
          dialog.querySelector<HTMLElement>('.gh-dialog-head button')
        )?.focus();
      });
    });
    const title = () =>
      t(
        !model.editing
          ? 'schedule.title'
          : model.editing === 'new'
            ? 'schedule.new'
            : 'schedule.edit',
      );
    return (
      <>
        <button
          type="button"
          class="gh-btn"
          onClick={model.open}
          aria-haspopup="dialog"
        >
          <Calendar aria-hidden="true" />
          {t('schedule.title')}
        </button>
        <GlassDialog
          ref={model.dialog}
          aria-label={title()}
          className="gh-dialog schedule-dialog"
          data-editing={!!model.editing}
          onClose={model.reset}
          onCancel={(event) => {
            event.preventDefault();
            model.dismiss(model.editing ? 'form' : 'dialog');
          }}
          closeOnBackdrop={!model.editing && !model.writing}
        >
          <header class="gh-dialog-head">
            <div class="flex min-w-0 items-center gap-2">
              <Calendar
                className="size-5 shrink-0 text-brand-ink"
                aria-hidden="true"
              />
              <h2 class="gh-dialog-title">{title()}</h2>
              {!model.editing && !model.busy && (
                <span class="gh-hint">{model.schedules.length}</span>
              )}
            </div>
            <button
              type="button"
              class="gh-btn gh-btn-quiet gh-btn-icon"
              aria-label={t('common.close')}
              disabled={model.writing}
              onClick={() => model.dismiss('dialog')}
            >
              <Xmark aria-hidden="true" />
            </button>
          </header>
          <Show
            when={model.editing}
            keyed
            fallback={
              <>
                <div class="schedule-tools">
                  <label>
                    <Magnifier className="size-4" aria-hidden="true" />
                    <input
                      type="search"
                      class="gh-input"
                      aria-label={t('schedule.find')}
                      placeholder={t('schedule.search')}
                      value={model.filter}
                      onInput={(e) => {
                        model.filter = e.currentTarget.value;
                      }}
                    />
                  </label>
                  <Show when={model.access().save}>
                    <button
                      type="button"
                      class="gh-btn gh-btn-primary"
                      disabled={model.busy || model.stale}
                      onClick={() => {
                        model.reset();
                        model.editing = 'new';
                      }}
                    >
                      <Plus aria-hidden="true" />
                      {t('schedule.new')}
                    </button>
                  </Show>
                </div>
                <div class="schedule-list">
                  {model.busy && (
                    <p class="gh-hint" role="status">
                      {t('common.loading')}
                    </p>
                  )}
                  {model.success && (
                    <p
                      role="status"
                      class="flex items-center gap-2 text-brand-ink text-sm"
                    >
                      <Check className="size-4" aria-hidden="true" />
                      {t('schedule.done')}
                    </p>
                  )}
                  {model.error && (
                    <div class="flex flex-wrap items-center gap-2">
                      <p class="gh-error" role="alert">
                        {model.error}
                      </p>
                      <button
                        class="gh-btn gh-btn-sm"
                        type="button"
                        disabled={model.busy}
                        onClick={() => void model.execute()}
                      >
                        {t('localCopies.refresh')}
                      </button>
                    </div>
                  )}
                  <Show
                    when={model.visible.length}
                    fallback={
                      !model.busy &&
                      !model.error && (
                        <div class="schedule-empty">
                          <Calendar aria-hidden="true" className="size-7" />
                          <h3>
                            {t(
                              model.schedules.length
                                ? 'palette.noResults'
                                : 'schedule.empty',
                            )}
                          </h3>
                          {!model.schedules.length && model.access().save && (
                            <p class="gh-hint">{t('schedule.newHint')}</p>
                          )}
                        </div>
                      )
                    }
                  >
                    <fieldset disabled={model.busy} class="min-w-0">
                      <For each={model.visible}>
                        {(item) => <ScheduleRow item={item} />}
                      </For>
                    </fieldset>
                  </Show>
                </div>
              </>
            }
          >
            {(item) => (
              <ScheduleForm schedule={item === 'new' ? undefined : item} />
            )}
          </Show>
          <ScheduleConfirm />
          <Show when={model.discard}>
            <ConfirmDialog
              title={t('management.discardTitle')}
              confirmLabel={t('management.discard')}
              danger
              onCancel={() => {
                model.discard = null;
              }}
              onConfirm={model.discardChanges}
            >
              {t('management.discardHint')}
            </ConfirmDialog>
          </Show>
        </GlassDialog>
      </>
    );
  },
);
