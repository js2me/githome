import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, For, Show } from 'solid-js';
import {
  selectOptions,
  supportsChoice,
} from '@/shared/api/gitlab/endpoints/projects/edits/options';
import { pipelineRequirement } from '@/shared/api/gitlab/endpoints/projects/edits/pipelines';
import { t } from '@/shared/lib/i18n';
import { BranchesDown, ChevronRight } from '@/shared/lib/solid/icons';
import { ResourceVM } from '../../../../model/vm';
import { TargetBranchRules } from '../../../../target-rules/ui';
import { SettingToggle } from './toggle';
import { TrainSettings } from './trains';

export function MergeSettings() {
  const model = useViewModel(ResourceVM);
  const initial = model.resource!;
  const [rules, setRules] = createSignal(false);
  const [method, setMethod] = createSignal(initial.merge_method);
  const [required, setRequired] = createSignal(
    initial.only_allow_merge_if_pipeline_succeeds,
  );
  const rebaseHint = () => {
    const key = pipelineRequirement('automatic_rebase_enabled', {
      merge_method: method(),
    });
    return key && t(key);
  };
  return (
    <div class="resource-stack" hidden={model.section !== 'merge'}>
      <div class="resource-pair">
        {supportsChoice(initial, 'merge_method') && (
          <label class="gh-field">
            {t('management.method')}
            <select
              class="gh-input"
              name="merge_method"
              value={initial.merge_method}
              onChange={(event) => {
                const value = event.currentTarget.value;
                setMethod(
                  selectOptions.merge_method.find((item) => item === value),
                );
              }}
            >
              <option value="merge">Merge commit</option>
              <option value="rebase_merge">Merge commit · semi-linear</option>
              <option value="ff">Fast-forward</option>
            </select>
          </label>
        )}
        {supportsChoice(initial, 'squash_option') && (
          <label class="gh-field">
            {t('management.squash')}
            <select
              class="gh-input"
              name="squash_option"
              value={initial.squash_option}
            >
              <For each={selectOptions.squash_option}>
                {(option) => (
                  <option value={option}>{t(`management.${option}`)}</option>
                )}
              </For>
            </select>
          </label>
        )}
      </div>
      {initial.kind === 'projects' && model.access.edit === true && (
        <>
          <button
            type="button"
            class="resource-action"
            data-target-rules
            onClick={() => setRules(true)}
          >
            <BranchesDown aria-hidden="true" />
            <span class="grid min-w-0 gap-1">
              {t('targetRules.title')}
              <span class="gh-hint">{t('targetRules.entry')}</span>
            </span>
            <ChevronRight className="ms-auto" aria-hidden="true" />
          </button>
          <Show when={rules()}>
            <TargetBranchRules
              connection={model.payload.connection}
              projectId={initial.id}
              projectPath={initial.fullPath}
              onClose={() => setRules(false)}
            />
          </Show>
        </>
      )}
      <SettingToggle
        name="automatic_rebase_enabled"
        disabledHint={rebaseHint()}
      />
      <SettingToggle name="remove_source_branch_after_merge" />
      <SettingToggle name="resolve_outdated_diff_discussions" />
      <SettingToggle name="autoclose_referenced_issues" />
      <SettingToggle name="only_allow_merge_if_all_discussions_are_resolved" />
      <SettingToggle name="only_allow_merge_if_all_status_checks_passed" />
      <SettingToggle
        name="only_allow_merge_if_pipeline_succeeds"
        onChange={setRequired}
      />
      <SettingToggle
        name="allow_merge_on_skipped_pipeline"
        disabledHint={
          !required() ? t('management.needsSuccessfulPipeline') : undefined
        }
      />
      <TrainSettings method={method()} />
    </div>
  );
}
