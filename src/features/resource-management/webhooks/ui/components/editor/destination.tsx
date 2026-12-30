import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { WebhooksVM } from '../../../model/vm';
import { Pairs } from './pairs';

export function Destination() {
  const model = useViewModel(WebhooksVM);
  const draft = model.draft!;
  return (
    <>
      <p class="gh-hint">{t('hooks.outside')}</p>
      <Show when={model.scope.kind === 'groups'}>
        <p class="gh-hint">{t('hooks.groupImpact')}</p>
      </Show>
      <label class="gh-field">
        {t('resourceLabels.name')}
        <input
          class="gh-input"
          name="hook-name"
          maxlength={255}
          value={draft.fields.name}
          onInput={(event) => draft.set({ name: event.currentTarget.value })}
        />
      </label>
      <label class="gh-field">
        {t('resourceLabels.description')}
        <textarea
          class="gh-input"
          rows={2}
          name="hook-description"
          maxlength={2048}
          value={draft.fields.description}
          onInput={(event) =>
            draft.set({ description: event.currentTarget.value })
          }
        />
      </label>
      <Show when={draft.initial}>
        {(hook) => (
          <>
            <p class="font-mono text-[13px]">{hook().origin}</p>
            <label class="resource-check">
              <input
                type="checkbox"
                name="replace-url"
                checked={draft.fields.replace}
                onChange={(event) =>
                  draft.set({ replace: event.currentTarget.checked })
                }
              />
              {t('hooks.replace')}
            </label>
            <Show when={draft.fields.replace}>
              <p class="gh-error">{t('hooks.replaceHint')}</p>
            </Show>
          </>
        )}
      </Show>
      <Show when={draft.fields.replace}>
        <label class="gh-field">
          {t('hooks.url')}
          <input
            type="url"
            class="gh-input"
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
            maxlength={8192}
            name="url"
            placeholder="https://example.com/hook"
            required
            onInput={draft.touched}
          />
        </label>
      </Show>
      <Show when={draft.fields.replace || !!draft.initial?.variables?.length}>
        <Pairs collection="url_variables" />
      </Show>
    </>
  );
}
