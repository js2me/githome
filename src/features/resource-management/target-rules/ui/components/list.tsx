import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, For, Show } from 'solid-js';
import { targetForSource } from '@/shared/api/gitlab/endpoints/projects/targets/rules';
import { t } from '@/shared/lib/i18n';
import { ArrowRight, TrashBin } from '@/shared/lib/solid/icons';
import { TargetRulesVM } from '../../model/vm';

export function TargetRuleList() {
  const model = useViewModel(TargetRulesVM);
  const [source, setSource] = createSignal('');
  const rules = () => model.report?.rules ?? [];
  const matching = () => targetForSource(rules(), source().trim());
  return (
    <div class="grid min-w-0 gap-4">
      <p class="gh-hint">{t('targetRules.hint')}</p>
      <Show when={rules().length} fallback={<p>{t('targetRules.empty')}</p>}>
        <div class="grid min-w-0 gap-1.5">
          <label class="gh-field">
            {t('targetRules.test')}
            <input
              class="gh-input font-mono text-[13px]"
              placeholder="feature/login"
              value={source()}
              name="sample"
              autocomplete="off"
              autocapitalize="off"
              spellcheck={false}
              onInput={(event) => setSource(event.currentTarget.value)}
            />
          </label>
          <Show when={source().trim()}>
            <p role="status" class="gh-hint break-all" data-target-preview>
              {matching()
                ? t('targetRules.applies', {
                    name: matching()!.name,
                    branch: matching()!.targetBranch,
                  })
                : t('targetRules.noMatch')}
            </p>
          </Show>
        </div>
        <ol class="grid min-w-0 divide-y divide-border-subtle">
          <For each={rules()}>
            {(rule, index) => (
              <li
                class="flex min-w-0 items-center gap-2 py-2"
                data-target-id={rule.id}
                classList={{
                  'text-[var(--glass-accent)]': matching() === rule,
                }}
              >
                <span class="gh-hint shrink-0 tabular-nums">
                  {index() + 1}.
                </span>
                <div class="flex min-w-0 grow flex-wrap items-center gap-x-2 gap-y-1 break-all font-mono text-[13px]">
                  <span>{rule.name}</span>
                  <ArrowRight
                    className="size-4 shrink-0 text-fg-muted"
                    aria-hidden="true"
                  />
                  <strong class="font-semibold">{rule.targetBranch}</strong>
                </div>
                {model.report?.editable && (
                  <button
                    type="button"
                    class="gh-btn gh-btn-quiet gh-btn-icon shrink-0"
                    aria-label={t('targetRules.deleteNamed', {
                      name: rule.name,
                    })}
                    title={t('targetRules.deleteNamed', { name: rule.name })}
                    disabled={!model.canManage}
                    onClick={() => model.edit(rule)}
                  >
                    <TrashBin aria-hidden="true" className="text-danger-fg" />
                  </button>
                )}
              </li>
            )}
          </For>
        </ol>
      </Show>
      {!model.report?.editable && (
        <p class="gh-hint">{t('targetRules.permission')}</p>
      )}
    </div>
  );
}
