import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { formatDuration } from '@/shared/api/gitlab/endpoints/merge-requests/time-tracking/duration';
import { t } from '@/shared/lib/i18n';
import { TimeTrackingVM } from '../../model/vm';
import { EntryRow } from './entry';

export function TimeEditor() {
  const model = useViewModel(TimeTrackingVM);
  const focus = (el: HTMLInputElement) =>
    queueMicrotask(() => {
      if (el.isConnected && !window.matchMedia('(pointer: coarse)').matches)
        el.focus();
    });
  return (
    <fieldset
      class="grid min-w-0 gap-4"
      disabled={model.writing || model.blocked}
    >
      <Show when={model.pane === 'log' || model.pane === 'estimate'}>
        <label class="gh-field">
          {t('issues.duration')}
          <input
            ref={focus}
            type="text"
            class="gh-input"
            name="duration"
            dir="ltr"
            placeholder="1h 30m"
            value={model.duration}
            maxlength={128}
            required
            autocomplete="off"
            onInput={(event) => {
              model.duration = event.currentTarget.value;
            }}
            aria-invalid={model.invalidDuration}
          />
          <span class="gh-hint">{t('mrTime.hint')}</span>
          {model.pane === 'log' && model.report?.canManage && (
            <span class="gh-hint">{t('mrTime.negative')}</span>
          )}
          {model.invalidDuration && (
            <span class="gh-error" role="alert">
              {t('mrTime.invalid')}
            </span>
          )}
        </label>
      </Show>
      <Show when={model.pane === 'log'}>
        <Show when={model.dateAllowed || model.when}>
          <label class="gh-field">
            {t('mrTime.when')}
            <input
              class="gh-input"
              name="spentAt"
              type="datetime-local"
              value={model.when}
              onInput={(event) => {
                model.when = event.currentTarget.value;
              }}
              aria-invalid={model.dateError}
            />
            <span class="gh-hint">{t('mrTime.now')}</span>
            {model.dateError && (
              <span class="gh-error" role="alert">
                {t(model.negative ? 'mrTime.negative' : 'mrTime.dateError')}
              </span>
            )}
          </label>
        </Show>
        <label class="gh-field">
          {t('mrTime.summary')}
          <textarea
            class="gh-input"
            name="summary"
            value={model.summary}
            rows={3}
            maxlength={255}
            onInput={(event) => {
              model.summary = event.currentTarget.value;
            }}
          />
        </label>
      </Show>
      <Show when={model.selected} keyed>
        {(item) => <EntryRow entry={item} />}
      </Show>
      <Show when={model.pane === 'resetSpent'}>
        <label class="gh-field">
          {t('mrTime.resetAll', { iid: model.scope.iid })}
          <input
            ref={focus}
            type="text"
            class="gh-input"
            name="confirm"
            required
            autocomplete="off"
            placeholder={`!${model.scope.iid}`}
            value={model.confirmation}
            onInput={(event) => {
              model.confirmation = event.currentTarget.value;
            }}
          />
        </label>
      </Show>
      <Show when={model.preview}>
        {(values) => (
          <p role="status" class="mr-time-preview" data-time-preview>
            {t('mrTime.after')} ·{' '}
            {model.pane === 'estimate' || model.pane === 'resetEstimate'
              ? t('issues.estimate')
              : t('issues.spent')}
            <strong class="ms-auto" dir="ltr">
              {model.pane === 'resetEstimate'
                ? '—'
                : formatDuration(
                    model.pane === 'estimate'
                      ? values().estimate
                      : values().spent,
                  )}
            </strong>
          </p>
        )}
      </Show>
    </fieldset>
  );
}
