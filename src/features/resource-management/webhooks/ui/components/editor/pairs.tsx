import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import type { Collection } from '@/shared/api/gitlab/endpoints/projects/webhooks/edit/secrets';
import { t } from '@/shared/lib/i18n';
import { Plus, TrashBin, Xmark } from '@/shared/lib/solid/icons';
import { WebhooksVM } from '../../../model/vm';

export function Pairs(props: { collection: Collection }) {
  const model = useViewModel(WebhooksVM);
  const draft = model.draft!;
  const { collection } = props;
  const variable = collection === 'url_variables';
  const field = variable ? 'variables' : 'headers';
  const keys = draft.initial?.[field] ?? [];
  const editable = () =>
    variable
      ? draft.fields.replace && !keys.length
      : !draft.initial || !draft.fields.replace;
  return (
    <section class="hooks-summary">
      <div class="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h3 class="font-medium text-[13px]">{t(`hooks.${collection}`)}</h3>
        <Show when={editable()}>
          <button
            type="button"
            class="gh-btn gh-btn-sm"
            data-add-key={collection}
            disabled={draft[field].length >= 20}
            onClick={() => draft.add(collection)}
          >
            <Plus aria-hidden="true" />
            {t('hooks.addPair')}
          </button>
        </Show>
      </div>
      <Show when={variable}>
        <p class="gh-hint">
          {t(keys.length ? 'hooks.variablesHint' : 'hooks.variableHelp')}
        </p>
      </Show>
      <Show when={!variable && !editable()}>
        <p class="gh-hint">{t('hooks.replaceHint')}</p>
      </Show>
      <For each={keys}>
        {(key) => (
          <div class="flex min-w-0 items-center justify-between gap-2">
            <bdi class="font-mono text-xs">{key}</bdi>
            <button
              type="button"
              class="gh-btn gh-btn-icon gh-btn-sm gh-btn-danger gh-btn-quiet"
              data-remove-key={key}
              disabled={model.dirty}
              aria-label={`${t('hooks.removeKey')} · ${key}`}
              title={t('hooks.removeKey')}
              onClick={() => model.removeKey(collection, key)}
            >
              <TrashBin aria-hidden="true" />
            </button>
          </div>
        )}
      </For>
      <Show when={editable()}>
        <For each={draft[field]}>
          {(id) => (
            <div class="hooks-pairs">
              <input
                class="gh-input"
                name={`${collection}-key-${id}`}
                aria-label={t('hooks.key')}
                placeholder={t('hooks.key')}
                autocomplete="off"
                spellcheck={false}
                autocapitalize="off"
                maxlength={255}
                onInput={draft.touched}
              />
              <input
                class="gh-input"
                name={`${collection}-value-${id}`}
                aria-label={t('hooks.value')}
                placeholder={t('hooks.value')}
                type="password"
                autocomplete="new-password"
                spellcheck={false}
                autocapitalize="off"
                maxlength={2048}
                onInput={draft.touched}
              />
              <button
                type="button"
                class="gh-btn gh-btn-icon gh-btn-sm gh-btn-quiet"
                aria-label={t('hooks.removeKey')}
                onClick={() => draft.remove(collection, id)}
              >
                <Xmark aria-hidden="true" />
              </button>
            </div>
          )}
        </For>
      </Show>
    </section>
  );
}
