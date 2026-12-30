import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { logging } from '@/shared/api/gitlab/endpoints/projects/webhooks/contracts';
import { t } from '@/shared/lib/i18n';
import { WebhooksVM } from '../../../model/vm';
import { Pairs } from './pairs';

export function Options() {
  const draft = useViewModel(WebhooksVM).draft!;
  const configured = (key: 'token' | 'signing_token') =>
    key === 'token' ? draft.initial?.token : draft.initial?.signingToken;
  return (
    <>
      <div class="hooks-stack">
        <label class="resource-check">
          <input
            type="checkbox"
            name="enable_ssl_verification"
            checked={draft.fields.verifyTls}
            disabled={draft.initial?.verifyTls !== false}
            onChange={(event) =>
              draft.set({ verifyTls: event.currentTarget.checked })
            }
          />
          {t('hooks.enable_ssl_verification')}
        </label>
        <For each={logging}>
          {(key) => (
            <Show when={draft.fields.logs[key] !== undefined}>
              <label class="resource-check">
                <input
                  type="checkbox"
                  name={key}
                  checked={draft.fields.logs[key]}
                  onChange={(event) =>
                    draft.log(key, event.currentTarget.checked)
                  }
                />
                {t(`hooks.${key}`)}
              </label>
            </Show>
          )}
        </For>
      </div>
      <p class="gh-hint">{t('hooks.credentialsHint')}</p>
      <div class="hooks-pair">
        <For each={['token', 'signing_token'] as const}>
          {(key) => (
            <label class="gh-field">
              <span>
                {t(`hooks.${key}`)}
                {configured(key) && (
                  <span class="gh-hint"> · {t('hooks.configured')}</span>
                )}
              </span>
              <input
                class="gh-input"
                name={key}
                type="password"
                spellcheck={false}
                autocomplete="new-password"
                autocapitalize="off"
                maxlength={key === 'token' ? 8192 : 50}
                placeholder={key === 'signing_token' ? 'whsec_…' : ''}
                onInput={draft.touched}
              />
            </label>
          )}
        </For>
      </div>
      <Pairs collection="custom_headers" />
      <Show when={draft.initial?.template}>
        <label class="resource-check">
          <input
            type="checkbox"
            name="clear-template"
            checked={draft.fields.clearTemplate}
            onChange={(event) =>
              draft.set({ clearTemplate: event.currentTarget.checked })
            }
          />
          {t('hooks.clearTemplate')}
        </label>
      </Show>
      <Show when={!draft.fields.clearTemplate}>
        <label class="gh-field">
          <span>
            {t('hooks.custom_webhook_template')}
            {draft.initial?.template && (
              <span class="gh-hint"> · {t('hooks.configured')}</span>
            )}
          </span>
          <textarea
            class="gh-input font-mono text-[13px]"
            name="custom_webhook_template"
            spellcheck={false}
            autocomplete="off"
            autocapitalize="off"
            maxlength={4096}
            rows={3}
            placeholder={'{"event": "{{object_kind}}"}'}
            onInput={draft.touched}
          />
        </label>
      </Show>
    </>
  );
}
