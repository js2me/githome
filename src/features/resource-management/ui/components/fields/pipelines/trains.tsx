import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, For } from 'solid-js';
import {
  enforcementLevels,
  pipelineRequirement,
  supportsPipelineField,
} from '@/shared/api/gitlab/endpoints/projects/edits/pipelines';
import type { Resource } from '@/shared/api/gitlab/endpoints/projects/management';
import { t } from '@/shared/lib/i18n';
import { hasToggle } from '../../../../model/features/fields';
import { ResourceVM } from '../../../../model/vm';
import { SettingToggle } from './toggle';

export function TrainSettings(props: { method: Resource['merge_method'] }) {
  const model = useViewModel(ResourceVM);
  const initial = model.resource!;
  const [results, setResults] = createSignal(initial.merge_pipelines_enabled);
  const [trains, setTrains] = createSignal(initial.merge_trains_enabled);
  const [enforcement, setEnforcement] = createSignal(
    initial.merge_train_enforcement,
  );
  const active = () => results() && trains();
  const skipHint = () => {
    const key = pipelineRequirement('merge_trains_skip_train_allowed', {
      merge_method: props.method,
      merge_pipelines_enabled: results(),
      merge_trains_enabled: trains(),
      merge_train_enforcement: enforcement(),
    });
    return key && t(key);
  };
  return (
    hasToggle(initial, 'merge_pipelines_enabled', model.access.edit) && (
      <fieldset class="grid min-w-0 gap-3 border-border-subtle border-t pt-3">
        <SettingToggle
          name="merge_pipelines_enabled"
          hint={t('management.mergedResultsHint')}
          onChange={setResults}
        />
        <SettingToggle
          name="merge_trains_enabled"
          onChange={setTrains}
          disabledHint={
            !results() ? t('management.needsMergedResults') : undefined
          }
        />
        <fieldset
          class="grid min-w-0 gap-3 border-border-subtle border-s-2 ps-3"
          disabled={!active()}
          hidden={!active()}
        >
          {supportsPipelineField(initial, 'merge_train_enforcement') && (
            <label class="gh-field resource-feature-level">
              {t('management.merge_train_enforcement')}
              <select
                class="gh-input"
                name="merge_train_enforcement"
                value={initial.merge_train_enforcement}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setEnforcement(
                    enforcementLevels.find((item) => item === value),
                  );
                }}
              >
                <For each={enforcementLevels}>
                  {(level) => (
                    <option value={level}>{t(`management.${level}`)}</option>
                  )}
                </For>
              </select>
            </label>
          )}
          {supportsPipelineField(initial, 'max_pipelines_per_merge_train') && (
            <label class="gh-field resource-feature-level">
              {t('management.max_pipelines_per_merge_train')}
              <input
                class="gh-input"
                type="number"
                min="1"
                max="2147483647"
                step="1"
                inputmode="numeric"
                name="max_pipelines_per_merge_train"
                placeholder={t('management.serverDefault')}
                value={initial.max_pipelines_per_merge_train ?? ''}
                onInvalid={() => model.select('merge')}
              />
            </label>
          )}
          <SettingToggle
            name="merge_trains_skip_train_allowed"
            disabledHint={skipHint()}
            hint={t('management.skipTrainHint')}
          />
        </fieldset>
      </fieldset>
    )
  );
}
