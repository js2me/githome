import { useViewModel } from 'mobx-view-model-solid';
import { createResource, Show } from 'solid-js';
import { BranchField } from '@/features/manage-merge-request/ui/components/picker/branch-field';
import { getProjectBranches } from '@/shared/api/gitlab/endpoints/repository/get-project-branches';
import { t } from '@/shared/lib/i18n';
import { TargetRulesVM } from '../../model/vm';
import '@/features/manage-merge-request/ui/dialog.css';

export function TargetRuleEditor() {
  const model = useViewModel(TargetRulesVM);
  const { connection, projectId } = model.scope;
  const [branches] = createResource(() =>
    getProjectBranches(connection, projectId, model.unmountSignal),
  );
  return (
    <fieldset class="grid min-w-0 gap-4" disabled={model.writing}>
      <label class="gh-field">
        {t('targetRules.pattern')}
        <input
          name="pattern"
          class="gh-input font-mono text-[13px]"
          required
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          placeholder="feature/*"
          value={model.pattern}
          onInput={(event) =>
            model.update('pattern', event.currentTarget.value)
          }
        />
        <span class="gh-hint">{t('targetRules.patternHint')}</span>
      </label>
      <BranchField
        name="target"
        branches={branches}
        value={model.branch}
        onChange={(value) => model.update('branch', value)}
      />
      <Show when={model.overlap}>
        {(rule) => (
          <p class="gh-hint" role="status">
            {t('targetRules.overlap', {
              name: rule().name,
              branch: rule().targetBranch,
            })}
          </p>
        )}
      </Show>
      <Show when={model.violation}>
        {(key) => (
          <p role="alert" class="gh-error">
            {t(key())}
          </p>
        )}
      </Show>
    </fieldset>
  );
}
