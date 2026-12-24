import { createMemo, Show } from 'solid-js';
import type { AiTask, CodexReasoningEffort } from '@/shared/lib/ai/types';
import { type MessageKey, t } from '@/shared/lib/i18n';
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
export const CodexTaskSetting = (props: {
  task: AiTask;
  model: CodexCliSettings;
}) => {
  const model = props.model;
  const selection = createMemo(() => model.getSelection(props.task));
  const models = () => model.models ?? [];
  const reasoningModel = () => model.getReasoningModel(props.task);
  const effortLevels = () => reasoningModel()?.reasoningEfforts ?? [];
  const unavailableModel = createMemo(() => {
    const { model: selected } = selection();
    return selected && !models().some(({ id }) => id === selected)
      ? selected
      : undefined;
  });
  const unavailableEffort = () => {
    const { effort } = selection();
    return effort && !effortLevels().includes(effort) ? effort : undefined;
  };
  return (
    <fieldset class="min-w-0 rounded-lg border border-border-default px-3 pb-3">
      <legend class="px-1 font-semibold text-sm">
        {t(props.task === 'discuss' ? 'ai.taskDiscuss' : 'ai.taskSearch')}
      </legend>
      <div class="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
        <label class="grid min-w-0 gap-1 text-fg-muted text-xs">
          {t('settings.codexModel')}
          <select
            class={selectClass}
            value={selection().model ?? ''}
            onChange={(event) =>
              model.setModel(props.task, event.currentTarget.value)
            }
            disabled={!models().length && !selection().model}
          >
            <option value="">{t('settings.codexCliDefault')}</option>
            {unavailableModel() && (
              <option value={unavailableModel()} disabled>
                {model.models
                  ? t('settings.codexModelUnavailable', {
                      model: unavailableModel(),
                    })
                  : unavailableModel()}
              </option>
            )}
            {models().map(({ id, label }) => (
              <option value={id}>{label}</option>
            ))}
          </select>
        </label>
        <label class="grid min-w-0 gap-1 text-fg-muted text-xs">
          {t('settings.codexEffort')}
          <select
            class={selectClass}
            value={selection().effort ?? ''}
            onChange={(event) =>
              model.setEffort(props.task, event.currentTarget.value)
            }
            disabled={!effortLevels().length && !selection().effort}
          >
            <option value="">{t('settings.codexEffortDefault')}</option>
            <Show when={unavailableEffort()}>
              {(effort) => (
                <option value={effort()} disabled>
                  {effortLabel(effort())}
                </option>
              )}
            </Show>
            {effortLevels().map((effort) => (
              <option value={effort}>{effortLabel(effort)}</option>
            ))}
          </select>
        </label>
      </div>
    </fieldset>
  );
};
