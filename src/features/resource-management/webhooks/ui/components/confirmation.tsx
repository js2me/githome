import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import type { HookEvent } from '@/shared/api/gitlab/endpoints/projects/webhooks/events';
import { getLocale, t } from '@/shared/lib/i18n';
import { fieldLabel, fieldValue } from '../../model/editor';
import { WebhooksVM } from '../../model/vm';

export function HookConfirmation() {
  const model = useViewModel(WebhooksVM);
  const origin = () => model.review?.origin ?? model.hook?.origin;
  return (
    <>
      <div class="hooks-summary">
        <Show when={model.hook?.name}>
          <p class="font-medium">{model.hook?.name}</p>
        </Show>
        <p class="font-mono text-[13px]">
          <Show
            when={model.review && model.draft?.fields.replace && model.hook}
          >
            {(hook) => <>{hook().origin} → </>}
          </Show>
          {origin()}
        </p>
        <Show
          when={
            !origin()?.startsWith('https://') ||
            !(model.draft?.fields.verifyTls ?? model.hook?.verifyTls)
          }
        >
          <p class="gh-error">{t('hooks.insecure')}</p>
        </Show>
        <Show when={model.scope.kind === 'groups'}>
          <p class="gh-hint">{t('hooks.groupImpact')}</p>
        </Show>
      </div>
      <Show when={model.review}>
        {(review) => (
          <>
            <dl class="hooks-review" data-hook-review>
              <For each={review().keys.filter((key) => key !== 'url')}>
                {(key) => (
                  <div class="resource-policy-row">
                    <dt class="text-fg-muted">{fieldLabel(key)}</dt>
                    <dd class="whitespace-pre-wrap font-medium">
                      {fieldValue(key, review(), model.draft!.fields)}
                    </dd>
                  </div>
                )}
              </For>
            </dl>
            <Show when={model.hook && model.draft?.fields.replace}>
              <p class="gh-error">{t('hooks.replaceHint')}</p>
            </Show>
          </>
        )}
      </Show>
      <Show when={model.pane === 'delete'}>
        <p>{t('hooks.deleteHint')}</p>
      </Show>
      <Show when={model.remove}>
        {(item) => (
          <>
            <p>
              {t(`hooks.${item().collection}`)} ·{' '}
              <bdi class="font-mono">{item().key}</bdi>
            </p>
            <p class="gh-hint">{t('hooks.removeKeyHint')}</p>
          </>
        )}
      </Show>
      <Show when={model.pane === 'test' && model.hook}>
        {(hook) => (
          <label class="gh-field">
            {t('hooks.event')}
            <select
              class="gh-input"
              data-hook-event
              value={model.event ?? ''}
              onChange={(event) =>
                model.selectEvent(event.currentTarget.value as HookEvent)
              }
            >
              <For each={model.tests(hook())}>
                {(key) => <option value={key}>{t(`hooks.${key}`)}</option>}
              </For>
            </select>
          </label>
        )}
      </Show>
      <Show when={model.delivery}>
        {(item) => (
          <p>
            #{item().id} ·{' '}
            {item().event ? t(`hooks.${item().event!}`) : t('review.unknown')} ·{' '}
            {new Date(item().createdAt).toLocaleString(getLocale())} ·{' '}
            {item().status ?? t('hooks.noResponse')}
          </p>
        )}
      </Show>
      <Show when={model.pane === 'test' || model.pane === 'resend'}>
        <p class="gh-error">{t('hooks.confirmDelivery')}</p>
      </Show>
      <Show
        when={model.typed}
        fallback={
          <label class="resource-check">
            <input
              type="checkbox"
              name="hook-approve"
              checked={model.confirmed}
              onChange={(event) => model.approve(event.currentTarget.checked)}
            />
            {t('hooks.confirmTarget')}
          </label>
        }
      >
        {(path) => (
          <label class="gh-field">
            {t('management.confirm', { path: path() })}
            <input
              name="hook-confirm"
              class="gh-input font-mono"
              autocomplete="off"
              autocapitalize="off"
              value={model.confirmation}
              onInput={(event) => model.type(event.currentTarget.value)}
            />
          </label>
        )}
      </Show>
    </>
  );
}
