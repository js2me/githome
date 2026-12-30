import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import type { Webhook } from '@/shared/api/gitlab/endpoints/projects/webhooks/contracts';
import { hookEvents } from '@/shared/api/gitlab/endpoints/projects/webhooks/events';
import { getLocale, t } from '@/shared/lib/i18n';
import { Clock, Pencil, Play, TrashBin } from '@/shared/lib/solid/icons';
import { WebhooksVM } from '../../model/vm';

export function HookRow(props: { hook: Webhook }) {
  const model = useViewModel(WebhooksVM);
  const item = props.hook;
  const state = () =>
    item.state ? t(`hooks.${item.state}`) : t('review.unknown');
  const events = () =>
    hookEvents(model.scope.kind)
      .filter((key) => item.events[key])
      .map((key) => t(`hooks.${key}`))
      .join(' · ');
  return (
    <li class="hooks-row" data-hook-id={item.id}>
      <div class="flex min-w-0 flex-wrap items-center gap-2">
        <strong class="font-semibold">{item.name || item.origin}</strong>
        <span class="text-fg-muted text-xs">#{item.id}</span>
        <span class="hooks-state" data-active={item.state === 'executable'}>
          {state()}
        </span>
      </div>
      <Show when={item.name}>
        <p class="font-mono text-[13px]">{item.origin}</p>
      </Show>
      <Show when={item.disabledUntil}>
        {(date) => (
          <p class="gh-hint">
            {t('hooks.pausedUntil', {
              date: new Date(date()).toLocaleString(getLocale()),
            })}
          </p>
        )}
      </Show>
      <Show when={item.description}>
        <p class="line-clamp-2 text-[13px]">{item.description}</p>
      </Show>
      <p class="gh-hint">{events()}</p>
      <Show when={item.events.push_events && item.pattern}>
        <p class="gh-hint font-mono">{item.pattern}</p>
      </Show>
      <Show when={!item.verifyTls || !item.origin.startsWith('https://')}>
        <p class="gh-error">{t('hooks.insecure')}</p>
      </Show>
      <div class="hooks-tools">
        <button
          class="gh-btn gh-btn-sm"
          type="button"
          data-hook-history
          disabled={!model.ready}
          onClick={() => void model.open(item, 'history')}
        >
          <Clock aria-hidden="true" />
          {t('hooks.history')}
        </button>
        <Show when={model.tests(item).length}>
          <button
            class="gh-btn gh-btn-sm gh-btn-icon"
            type="button"
            data-hook-test
            title={t('hooks.test')}
            aria-label={t('hooks.test')}
            disabled={!model.ready}
            onClick={() => void model.open(item, 'test')}
          >
            <Play aria-hidden="true" />
          </button>
        </Show>
        <button
          class="gh-btn gh-btn-sm gh-btn-icon"
          type="button"
          data-hook-edit
          title={t('hooks.edit')}
          aria-label={t('hooks.edit')}
          disabled={!model.ready}
          onClick={() => void model.open(item, 'edit')}
        >
          <Pencil aria-hidden="true" />
        </button>
        <button
          class="gh-btn gh-btn-sm gh-btn-icon gh-btn-danger gh-btn-quiet ms-auto"
          type="button"
          data-hook-delete
          title={t('hooks.delete')}
          aria-label={t('hooks.delete')}
          disabled={!model.ready}
          onClick={() => void model.open(item, 'delete')}
        >
          <TrashBin aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}
