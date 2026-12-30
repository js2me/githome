import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { tabs } from '../../../model/editor';
import { WebhooksVM } from '../../../model/vm';
import { Destination } from './destination';
import { Events } from './events';
import { Options } from './options';

export function HookEditor() {
  const model = useViewModel(WebhooksVM);
  const draft = model.draft!;
  return (
    <>
      <div role="group" aria-label={t('hooks.title')} class="hooks-tabs">
        <For each={tabs}>
          {(tab) => (
            <button
              type="button"
              class="gh-btn gh-btn-quiet"
              data-hook-tab={tab}
              aria-pressed={draft.tab === tab}
              onClick={() => draft.select(tab)}
            >
              {t(`hooks.${tab}`)}
            </button>
          )}
        </For>
      </div>
      <section hidden={draft.tab !== 'destination'} class="hooks-stack">
        <Destination />
      </section>
      <section hidden={draft.tab !== 'events'} class="hooks-stack">
        <Events />
      </section>
      <section hidden={draft.tab !== 'options'} class="hooks-stack">
        <Options />
      </section>
    </>
  );
}
