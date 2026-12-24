import { withPropsViewModel } from 'mobx-view-model-solid';
import {
  checkInterval,
  maxPeriod,
} from '@/entities/gitlab-merge-requests/model/auto-close/store';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { AutoCloseVM } from '../model/vm';
export const MergeRequestAutoClose = withPropsViewModel(
  AutoCloseVM,
  ({ model }) => {
    return (
      <section
        aria-labelledby="mr-auto-close-title"
        class="glass-panel grid min-w-0 gap-4 rounded-xl p-4 text-sm"
      >
        <header class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="mr-auto-close-title" class="font-semibold">
            {t('autoClose.title')}
          </h2>
          <span
            class={cn(
              'rounded-md px-2 py-1 text-xs',
              model.rule
                ? 'bg-[var(--glass-selected)] text-[var(--glass-accent)]'
                : 'bg-[var(--glass-hover)] text-fg-muted',
            )}
          >
            {model.status}
          </span>
        </header>
        <p class="max-w-prose text-fg-muted">{t('autoClose.description')}</p>
        <form
          class="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            model.save();
          }}
        >
          <label for="mr-auto-close-amount" class="font-medium">
            {t('autoClose.period')}
          </label>
          <div class="flex flex-wrap items-center gap-2 max-sm:grid max-sm:grid-cols-2">
            <input
              id="mr-auto-close-amount"
              class="glass-input min-w-0 rounded-lg px-3 py-2 sm:w-24"
              type="number"
              inputMode="numeric"
              required
              min={1}
              max={maxPeriod}
              step={1}
              value={model.amount}
              aria-invalid={!model.period}
              aria-describedby={
                !model.period ? 'mr-auto-close-error' : undefined
              }
              onInput={(event) => model.setAmount(event.currentTarget.value)}
            />
            <select
              class="glass-input max-w-full rounded-lg px-3 py-2"
              aria-label={t('autoClose.unit')}
              value={model.unit}
              onChange={(event) => model.setUnit(event.currentTarget.value)}
            >
              <option value="hour">{t('autoClose.hours')}</option>
              <option value="day">{t('autoClose.days')}</option>
            </select>
            <button
              type="submit"
              class="glass-primary rounded-lg px-3 py-2 font-medium max-sm:last:col-span-2"
              disabled={!model.canSave}
            >
              {t(model.rule ? 'common.save' : 'autoClose.enable')}
            </button>
            {model.rule && (
              <button
                type="button"
                class="glass-control rounded-lg px-3 py-2 font-medium"
                onClick={model.disable}
              >
                {t('autoClose.disable')}
              </button>
            )}
          </div>
          {!model.period && (
            <p
              id="mr-auto-close-error"
              role="alert"
              class="text-[var(--color-danger-fg)] text-xs"
            >
              {t('autoClose.invalid', {
                max: maxPeriod,
              })}
            </p>
          )}
        </form>
        <div class="grid gap-1 text-fg-muted text-xs">
          <p>
            {t('autoClose.schedule', {
              minutes: checkInterval / 60_000,
            })}
          </p>
          {model.lastCheck && <p role="status">{model.lastCheck.text}</p>}
          {model.lastCheck?.failed && (
            <p role="alert" class="text-[var(--color-danger-fg)]">
              {t('autoClose.error')}
            </p>
          )}
        </div>
      </section>
    );
  },
);
