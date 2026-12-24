import type { AiTask, CodexReasoningEffort } from '@/shared/lib/ai/types';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import type { CodexCliSettings } from '../../../model/integrations/codex-cli-settings';

const effortLabels: Partial<Record<CodexReasoningEffort, MessageKey>> = {
  none: 'settings.codexEffortNone',
  minimal: 'settings.codexEffortMinimal',
  low: 'settings.codexEffortLow',
  medium: 'settings.codexEffortMedium',
  high: 'settings.codexEffortHigh',
  xhigh: 'settings.codexEffortXhigh',
  max: 'settings.codexEffortMax',
  ultra: 'settings.codexEffortUltra',
};
const selectClass =
  'glass-control min-w-0 rounded-lg px-3 py-2 text-sm disabled:opacity-60';
function effortLabel(effort: CodexReasoningEffort) {
  const key = Object.hasOwn(effortLabels, effort)
    ? effortLabels[effort]
    : undefined;
  return key ? t(key) : effort;
}
export const CodexTaskSetting = (_props: {
  task: AiTask;
  model: CodexCliSettings;
}) => {
  const model = _props.model;
  const selection = derived(() => model.getSelection(_props.task));
  const models = derived(() => model.models ?? []);
  const reasoningModel = derived(() => model.getReasoningModel(_props.task));
  const effortLevels = derived(
    () => reasoningModel.value?.reasoningEfforts ?? [],
  );
  const unavailableModel = derived(() =>
    selection.value.model &&
    !models.value.some(({ id }) => id === selection.value.model)
      ? selection.value.model
      : undefined,
  );
  const unavailableEffort = derived(() =>
    selection.value.effort &&
    !effortLevels.value.includes(selection.value.effort)
      ? selection.value.effort
      : undefined,
  );
  return (
    <fieldset class="min-w-0 rounded-lg border border-border-default px-3 pb-3">
      <legend class="px-1 font-semibold text-sm">
        {t(_props.task === 'discuss' ? 'ai.taskDiscuss' : 'ai.taskSearch')}
      </legend>
      <div class="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
        <label class="grid min-w-0 gap-1 text-fg-muted text-xs">
          {t('settings.codexModel')}
          <select
            class={selectClass}
            value={selection.value.model ?? ''}
            onChange={(event) =>
              model.setModel(_props.task, event.currentTarget.value)
            }
            disabled={!models.value.length && !selection.value.model}
          >
            <option value="">{t('settings.codexCliDefault')}</option>
            {unavailableModel.value && (
              <option value={unavailableModel.value} disabled>
                {model.models
                  ? t('settings.codexModelUnavailable', {
                      model: unavailableModel.value,
                    })
                  : unavailableModel.value}
              </option>
            )}
            {models.value.map(({ id, label }) => (
              <option value={id}>{label}</option>
            ))}
          </select>
        </label>
        <label class="grid min-w-0 gap-1 text-fg-muted text-xs">
          {t('settings.codexEffort')}
          <select
            class={selectClass}
            value={selection.value.effort ?? ''}
            onChange={(event) =>
              model.setEffort(_props.task, event.currentTarget.value)
            }
            disabled={!effortLevels.value.length && !selection.value.effort}
          >
            <option value="">{t('settings.codexEffortDefault')}</option>
            {unavailableEffort.value && (
              <option value={unavailableEffort.value} disabled>
                {effortLabel(unavailableEffort.value)}
              </option>
            )}
            {effortLevels.value.map((effort) => (
              <option value={effort}>{effortLabel(effort)}</option>
            ))}
          </select>
        </label>
      </div>
    </fieldset>
  );
};
