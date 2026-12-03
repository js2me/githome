import { observer } from 'mobx-react-lite';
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

export const CodexTaskSetting = observer(
  ({ task, model }: { task: AiTask; model: CodexCliSettings }) => {
    const selection = model.getSelection(task);
    const models = model.models ?? [];
    const reasoningModel = model.getReasoningModel(task);
    const effortLevels = reasoningModel?.reasoningEfforts ?? [];
    const unavailableModel =
      selection.model && !models.some(({ id }) => id === selection.model)
        ? selection.model
        : undefined;
    const unavailableEffort =
      selection.effort && !effortLevels.includes(selection.effort)
        ? selection.effort
        : undefined;

    return (
      <fieldset className="min-w-0 rounded-lg border border-border-default px-3 pb-3">
        <legend className="px-1 font-semibold text-sm">
          {t(task === 'discuss' ? 'ai.taskDiscuss' : 'ai.taskSearch')}
        </legend>
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="grid min-w-0 gap-1 text-fg-muted text-xs">
            {t('settings.codexModel')}
            <select
              className={selectClass}
              value={selection.model ?? ''}
              onChange={(event) =>
                model.setModel(task, event.currentTarget.value)
              }
              disabled={!models.length && !selection.model}
            >
              <option value="">{t('settings.codexCliDefault')}</option>
              {unavailableModel && (
                <option value={unavailableModel} disabled>
                  {model.models
                    ? t('settings.codexModelUnavailable', {
                        model: unavailableModel,
                      })
                    : unavailableModel}
                </option>
              )}
              {models.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-fg-muted text-xs">
            {t('settings.codexEffort')}
            <select
              className={selectClass}
              value={selection.effort ?? ''}
              onChange={(event) =>
                model.setEffort(task, event.currentTarget.value)
              }
              disabled={!effortLevels.length && !selection.effort}
            >
              <option value="">{t('settings.codexEffortDefault')}</option>
              {unavailableEffort && (
                <option value={unavailableEffort} disabled>
                  {effortLabel(unavailableEffort)}
                </option>
              )}
              {effortLevels.map((effort) => (
                <option key={effort} value={effort}>
                  {effortLabel(effort)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </fieldset>
    );
  },
);
