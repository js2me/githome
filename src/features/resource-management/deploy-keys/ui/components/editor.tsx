import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { DeployKeysVM } from '../../model/vm';
import { KeyBranches } from './branches';
import { KeyIdentity } from './identity';
import { KeyList } from './list';

export function KeyEditor() {
  const model = useViewModel(DeployKeysVM);
  return (
    <Show
      when={model.pane !== 'enable'}
      fallback={
        <>
          <p class="gh-hint">{t('deployKeys.reuse')}</p>
          <label class="gh-field">
            {t('deployKeys.source')}
            <input
              type="text"
              name="key-source"
              dir="ltr"
              class="gh-input"
              required
              value={model.sourcePath}
              placeholder="team/project"
              spellcheck={false}
              autocomplete="off"
              autocapitalize="off"
              onInput={(event) => model.changeSource(event.currentTarget.value)}
            />
          </label>
          <Show when={model.source} keyed>
            {(result) => (
              <>
                <p
                  class="font-medium text-[13px]"
                  tabindex="-1"
                  data-key-result
                >
                  {t('deployKeys.owner')} · <bdi>{result.source.fullPath}</bdi>{' '}
                  #{result.source.id}
                </p>
                <KeyList />
              </>
            )}
          </Show>
        </>
      }
    >
      <Show when={model.selected} keyed>
        {(entry) => (
          <div class="deploy-summary">
            <KeyIdentity entry={entry} />
            <KeyBranches id={entry.id} />
          </div>
        )}
      </Show>
      <label class="gh-field">
        {t('deployKeys.name')}
        <input
          class="gh-input"
          name="key-name"
          value={model.name}
          required
          maxlength={255}
          autocomplete="off"
          aria-invalid={model.badTitle || undefined}
          onInput={(event) => {
            model.name = event.currentTarget.value;
          }}
        />
        <Show when={model.badTitle}>
          <span class="gh-error" role="alert">
            {t('deployKeys.invalid')}
          </span>
        </Show>
      </label>
      <Show when={model.pane === 'add'}>
        <label class="gh-field">
          {t('deployKeys.public')}
          <textarea
            name="key-public"
            required
            spellcheck={false}
            autocapitalize="off"
            autocomplete="off"
            autocorrect="off"
            dir="ltr"
            rows={4}
            class="gh-input resize-y font-mono text-[13px]"
            placeholder="ssh-ed25519 AAAA…"
            aria-invalid={model.invalidLine || undefined}
            ref={(node) => {
              node.value = model.key;
            }}
            onPaste={(event) => {
              const text = event.clipboardData?.getData('text/plain');
              if (text && /PRIVATE KEY/i.test(text)) {
                event.preventDefault();
                event.currentTarget.value = '';
                model.changeKey(text);
              }
            }}
            onInput={(event) => {
              const input = event.currentTarget;
              model.changeKey(input.value);
              if (/PRIVATE KEY/i.test(input.value)) input.value = '';
            }}
          />
          <Show when={model.invalidLine}>
            <span class="gh-error" role="alert">
              {t('deployKeys.badKey')}
            </span>
          </Show>
          <span class="gh-hint">{t('deployKeys.publicHint')}</span>
        </label>
        <label class="gh-field">
          {t('deployKeys.expiry')}
          <input
            type="datetime-local"
            class="gh-input"
            name="key-expires"
            value={model.when}
            aria-invalid={model.badDate || undefined}
            onInput={(event) => {
              model.when = event.currentTarget.value;
            }}
          />
          <span class="gh-hint">{t('deployKeys.expiresHint')}</span>
          <Show when={model.badDate}>
            <span class="gh-error" role="alert">
              {t('deployKeys.badDate')}
            </span>
          </Show>
        </label>
      </Show>
      <div class="grid gap-1.5">
        <label class="resource-check">
          <input
            type="checkbox"
            name="key-push"
            checked={model.write}
            disabled={!model.canWrite}
            onChange={(event) => {
              model.write = event.currentTarget.checked;
            }}
          />
          {t('deployKeys.push')}
        </label>
        <Show when={model.write}>
          <p class="gh-hint">{t('deployKeys.pushHint')}</p>
        </Show>
      </div>
    </Show>
  );
}
