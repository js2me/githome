import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, For, Show } from 'solid-js';
import {
  categories,
  type HistoryFilter,
  validCode,
} from '@/shared/api/gitlab/endpoints/projects/webhooks/events';
import { getLocale, t } from '@/shared/lib/i18n';
import {
  ArrowRotateRight,
  ChevronLeft,
  ChevronRight,
} from '@/shared/lib/solid/icons';
import { WebhooksVM } from '../../model/vm';

export function HookHistory() {
  const model = useViewModel(WebhooksVM);
  const [code, setCode] = createSignal(
    typeof model.status === 'number' ? String(model.status) : '',
  );
  const [custom, setCustom] = createSignal(typeof model.status === 'number');
  const change = (value: string) => {
    setCustom(value === 'code');
    if (value !== 'code') void model.history(1, value as HistoryFilter);
    else if (validCode(code())) void model.history(1, Number(code()));
  };
  const current = () =>
    !custom() || (!!code() && Number(code()) === model.status);
  return (
    <>
      <p class="font-mono text-[13px]">{model.hook?.origin}</p>
      <p class="gh-hint">{t('hooks.historyHint')}</p>
      <div class="hooks-pair">
        <select
          class="gh-input"
          aria-label={t('hooks.status')}
          data-hook-status
          value={custom() ? 'code' : model.status}
          onChange={(event) => change(event.currentTarget.value)}
        >
          <option value="">{t('resourceLabels.all')}</option>
          <For each={categories}>
            {(key) => <option value={key}>{t(`hooks.${key}`)}</option>}
          </For>
          <option value="code">{t('hooks.code')}</option>
        </select>
        <Show when={custom()}>
          <input
            class="gh-input"
            name="status-code"
            inputmode="numeric"
            maxlength="3"
            aria-label={t('hooks.code')}
            placeholder={t('hooks.code')}
            value={code()}
            aria-invalid={!!code() && !validCode(code())}
            onInput={(event) => {
              const value = event.currentTarget.value;
              setCode(value);
              if (validCode(value)) void model.history(1, Number(value));
            }}
          />
        </Show>
      </div>
      <Show when={current() && model.deliveries}>
        {(history) => (
          <>
            <ul class="hooks-list">
              <For
                each={history().items}
                fallback={<li class="gh-hint">{t('hooks.emptyHistory')}</li>}
              >
                {(item) => (
                  <li class="hooks-delivery" data-hook-delivery={item.id}>
                    <div class="grid min-w-0 gap-1">
                      <p class="font-medium">
                        {item.event
                          ? t(`hooks.${item.event}`)
                          : t('review.unknown')}
                      </p>
                      <time class="gh-hint" dateTime={item.createdAt}>
                        {new Date(item.createdAt).toLocaleString(getLocale())}
                      </time>
                    </div>
                    <span
                      class="hooks-state"
                      data-active={
                        item.status !== undefined &&
                        item.status >= 200 &&
                        item.status < 300
                      }
                    >
                      {item.status ?? t('hooks.noResponse')}
                    </span>
                    <Show when={item.event}>
                      <button
                        type="button"
                        class="gh-btn gh-btn-sm gh-btn-icon"
                        data-hook-resend
                        title={t('hooks.resend')}
                        aria-label={t('hooks.resend')}
                        onClick={() => model.resend(item)}
                      >
                        <ArrowRotateRight aria-hidden="true" />
                      </button>
                    </Show>
                  </li>
                )}
              </For>
            </ul>
            <Show when={history().page > 1 || history().next}>
              <div class="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  class="gh-btn gh-btn-sm"
                  data-hook-prev
                  disabled={history().page <= 1}
                  onClick={() =>
                    void model.history(history().page - 1, model.status)
                  }
                >
                  <ChevronLeft aria-hidden="true" />
                  {t('issues.previous')}
                </button>
                <span class="gh-hint">{history().page}</span>
                <button
                  type="button"
                  class="gh-btn gh-btn-sm"
                  data-hook-next
                  disabled={!history().next}
                  onClick={() =>
                    void model.history(history().page + 1, model.status)
                  }
                >
                  {t('issues.next')}
                  <ChevronRight aria-hidden="true" />
                </button>
              </div>
            </Show>
          </>
        )}
      </Show>
    </>
  );
}
