import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import {
  type HookEvent,
  hookEvents,
} from '@/shared/api/gitlab/endpoints/projects/webhooks/events';
import { t } from '@/shared/lib/i18n';
import { WebhooksVM } from '../../model/vm';
import { HookRow } from './row';

export function HookList() {
  const model = useViewModel(WebhooksVM);
  return (
    <>
      <Show when={model.scope.kind === 'groups'}>
        <p class="gh-hint">{t('hooks.groupImpact')}</p>
      </Show>
      <Show
        when={model.report?.hooks.length}
        fallback={<p class="gh-hint">{t('hooks.empty')}</p>}
      >
        <div class="hooks-pair">
          <input
            type="search"
            class="gh-input"
            data-hooks-search
            value={model.search}
            placeholder={t('hooks.search')}
            aria-label={t('hooks.search')}
            onInput={(event) => model.setSearch(event.currentTarget.value)}
          />
          <select
            class="gh-input"
            aria-label={t('hooks.event')}
            data-hook-filter
            value={model.filter}
            onChange={(event) =>
              model.setFilter(event.currentTarget.value as HookEvent | '')
            }
          >
            <option value="">{t('hooks.allEvents')}</option>
            <For each={hookEvents(model.scope.kind)}>
              {(key) => <option value={key}>{t(`hooks.${key}`)}</option>}
            </For>
          </select>
        </div>
        <ul class="hooks-list">
          <For
            each={model.visible}
            fallback={<li class="gh-hint">{t('management.noResults')}</li>}
          >
            {(hook) => <HookRow hook={hook} />}
          </For>
        </ul>
      </Show>
    </>
  );
}
