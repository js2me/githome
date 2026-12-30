import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { signature } from '../../model/draft';
import { StatusServicesVM } from '../../model/vm';
import { Branches } from './branches';

export function ServiceEditor() {
  const model = useViewModel(StatusServicesVM);
  const draft = model.draft!;
  return (
    <>
      <label class="gh-field">
        {t('statusServices.name')}
        <input
          class="gh-input"
          name="service-name"
          autocomplete="off"
          required
          value={draft.name}
          onInput={(event) => draft.set('name', event.currentTarget.value)}
        />
      </label>
      <Show
        when={
          draft.reenter && (draft.replace || (!draft.initial && draft.hmac))
        }
      >
        <p role="status" class="gh-hint">
          {t('statusServices.reenter')}
        </p>
      </Show>
      <Show when={draft.initial}>
        {(item) => (
          <div class="grid min-w-0 gap-2">
            <code class="text-[13px]">{item().endpoint.origin}</code>
            <label class="resource-check">
              <input
                type="checkbox"
                name="replace-address"
                checked={draft.replace}
                onChange={(event) =>
                  draft.set('replace', event.currentTarget.checked)
                }
              />
              {t('statusServices.replace')}
            </label>
          </div>
        )}
      </Show>
      <Show when={draft.replace}>
        <label class="gh-field">
          {t('statusServices.address')}
          <input
            class="gh-input"
            type="url"
            name="external_url"
            placeholder="https://example.com/check"
            required
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
            onInput={() => draft.set('entered', true)}
          />
          <span class="gh-hint">{t('statusServices.addressHint')}</span>
        </label>
      </Show>
      <Branches />
      <div class="grid min-w-0 gap-2">
        <Show
          when={!draft.initial}
          fallback={
            <strong class="font-medium text-[13px]">
              {signature(draft.hmac)}
            </strong>
          }
        >
          <label class="resource-check">
            <input
              type="checkbox"
              name="status-hmac"
              checked={draft.hmac}
              onChange={(event) =>
                draft.set('hmac', event.currentTarget.checked)
              }
            />
            {t('statusServices.sign')}
          </label>
          <Show when={draft.hmac}>
            <label class="gh-field">
              {t('statusServices.secret')}
              <input
                class="gh-input"
                type="password"
                name="shared_secret"
                required
                autocomplete="new-password"
                autocapitalize="off"
                spellcheck={false}
                onInput={() => draft.set('entered', true)}
              />
            </label>
          </Show>
        </Show>
        <p class="gh-hint">{t('statusServices.hmacHint')}</p>
      </div>
    </>
  );
}
