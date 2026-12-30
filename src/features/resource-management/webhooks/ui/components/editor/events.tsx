import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import {
  type Strategy,
  strategies,
} from '@/shared/api/gitlab/endpoints/projects/webhooks/contracts';
import { t } from '@/shared/lib/i18n';
import { WebhooksVM } from '../../../model/vm';
export function Events() {
  const draft = useViewModel(WebhooksVM).draft!;
  return (
    <>
      <Show when={draft.fields.events.push_events}>
        <div class="hooks-pair">
          <label class="gh-field">
            {t('hooks.branch_filter_strategy')}
            <select
              class="gh-input"
              name="branch_filter_strategy"
              value={draft.fields.strategy}
              onChange={(event) =>
                draft.set({ strategy: event.currentTarget.value as Strategy })
              }
            >
              <For each={strategies}>
                {(key) => <option value={key}>{t(`hooks.${key}`)}</option>}
              </For>
            </select>
          </label>
          <Show when={draft.fields.strategy !== 'all_branches'}>
            <label class="gh-field">
              {t('hooks.push_events_branch_filter')}
              <input
                class="gh-input font-mono"
                name="push_events_branch_filter"
                spellcheck={false}
                value={draft.fields.pattern}
                placeholder={
                  draft.fields.strategy === 'regex' ? '^release/' : 'release/*'
                }
                onInput={(event) =>
                  draft.set({ pattern: event.currentTarget.value })
                }
              />
            </label>
          </Show>
        </div>
      </Show>
      <div class="hooks-pair hooks-events">
        <For each={draft.events}>
          {(key) => (
            <label class="resource-check">
              <input
                type="checkbox"
                name={key}
                checked={draft.fields.events[key] ?? false}
                onChange={(event) =>
                  draft.toggle(key, event.currentTarget.checked)
                }
              />
              {t(`hooks.${key}`)}
            </label>
          )}
        </For>
      </div>
    </>
  );
}
