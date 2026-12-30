import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { accessFields } from '@/shared/lib/gitlab/protection/rules';
import { t } from '@/shared/lib/i18n';
import { ResourceVM } from '../../../model/vm';
import { GroupGrants } from './grants';

export function GroupRuleEditor() {
  const model = useViewModel(ResourceVM);
  const editor = model.groupRules!;
  const draft = () => editor.draft;
  const problem = () => (draft()?.name ? editor.invalid : undefined);
  return (
    <div class="resource-stack">
      <label class="gh-field">
        {t('groupRules.label')}
        <input
          class="gh-input font-mono"
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          placeholder="release/*"
          data-group-rule-name
          readOnly={!!editor.original || !editor.ready}
          value={draft()?.name ?? ''}
          onInput={(event) => editor.name(event.currentTarget.value)}
        />
        <Show when={!editor.original}>
          <span class="gh-hint">{t('protection.patternHint')}</span>
        </Show>
      </label>
      <Show when={problem()}>
        {(key) => (
          <p role="alert" class="gh-error">
            {t(key())}
          </p>
        )}
      </Show>
      <fieldset
        class="group-protection-fields min-w-0"
        disabled={!editor.ready}
      >
        <For each={accessFields}>
          {(field) => (
            <Show when={draft()?.[field] !== undefined}>
              <GroupGrants field={field} />
            </Show>
          )}
        </For>
        <p class="gh-hint">{t('protection.pushHint')}</p>
        <For
          each={['allow_force_push', 'code_owner_approval_required'] as const}
        >
          {(field) => (
            <Show when={draft()?.[field] !== undefined}>
              <label class="resource-check">
                <input
                  type="checkbox"
                  data-rule-flag={field}
                  checked={draft()?.[field]}
                  onChange={(event) =>
                    editor.flag(field, event.currentTarget.checked)
                  }
                />
                {t(
                  field === 'allow_force_push'
                    ? 'protection.force'
                    : 'protection.owners',
                )}
              </label>
            </Show>
          )}
        </For>
      </fieldset>
      <p class="gh-hint">{t('groupRules.intro')}</p>
    </div>
  );
}
