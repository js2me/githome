import { observer } from 'mobx-react-lite';
import { AI_CLEANUP_MAX_DAYS } from '@/shared/lib/ai/types';
import { getLocale, t } from '@/shared/lib/i18n';
import type { AiWorkspaceCleanupSettings } from '../../../model/integrations/ai-workspace-cleanup-settings';

const dayInput =
  'glass-control min-w-0 rounded-lg px-3 py-2 text-sm text-fg-default';

export const AiWorkspaceCleanupSetting = observer(
  ({ model }: { model: AiWorkspaceCleanupSettings }) => {
    const { settings, available, loading, saving, error } = model;
    if (!available) return null;

    const lastRun =
      settings?.lastRunAt !== undefined
        ? new Date(settings.lastRunAt)
        : undefined;
    const lastRunLabel =
      lastRun && !Number.isNaN(lastRun.getTime())
        ? new Intl.DateTimeFormat(getLocale(), {
            dateStyle: 'medium',
            timeStyle: 'short',
          }).format(lastRun)
        : undefined;

    return (
      <section
        className="grid gap-3 px-4 py-4"
        aria-labelledby="ai-workspace-cleanup"
      >
        <div>
          <h4 id="ai-workspace-cleanup" className="font-semibold text-sm">
            {t('settings.aiCleanupTitle')}
          </h4>
          <p className="mt-1 text-fg-muted text-xs">
            {t('settings.aiCleanupDescription')}
          </p>
        </div>

        {settings && (
          <>
            <label className="flex items-center justify-between gap-3 font-semibold text-sm">
              {t('settings.aiCleanupEnable')}
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-brand"
                checked={settings.enabled}
                disabled={loading || saving}
                onChange={(event) =>
                  void model.setEnabled(event.currentTarget.checked)
                }
              />
            </label>
            <form
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                void model.saveDays();
              }}
            >
              <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="grid min-w-0 gap-1 text-fg-muted text-xs">
                  {t('settings.aiCleanupIntervalDays')}
                  <input
                    type="number"
                    min={1}
                    max={AI_CLEANUP_MAX_DAYS}
                    step={1}
                    required
                    className={dayInput}
                    value={model.intervalDays}
                    disabled={loading || saving}
                    onChange={(event) =>
                      model.setIntervalDays(event.currentTarget.value)
                    }
                  />
                </label>
                <label className="grid min-w-0 gap-1 text-fg-muted text-xs">
                  {t('settings.aiCleanupIdleDays')}
                  <input
                    type="number"
                    min={1}
                    max={AI_CLEANUP_MAX_DAYS}
                    step={1}
                    required
                    className={dayInput}
                    value={model.maxIdleDays}
                    disabled={loading || saving}
                    onChange={(event) =>
                      model.setMaxIdleDays(event.currentTarget.value)
                    }
                  />
                </label>
              </div>
              {model.changed && !model.validDays && (
                <p className="text-fg-muted text-xs">
                  {t('settings.aiCleanupDayRange', {
                    max: AI_CLEANUP_MAX_DAYS,
                  })}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  className="glass-control rounded-lg px-3 py-2 font-semibold text-sm"
                  disabled={!model.canSave}
                >
                  {t(saving ? 'common.saving' : 'common.save')}
                </button>
                <p className="text-fg-muted text-xs">
                  {lastRunLabel
                    ? t('settings.aiCleanupLastRun', { date: lastRunLabel })
                    : t('settings.aiCleanupNeverRun')}
                </p>
              </div>
            </form>
          </>
        )}

        {loading && (
          <p className="text-fg-muted text-xs" role="status">
            {t('common.loading')}
          </p>
        )}
        {error && (
          <div
            className="flex flex-wrap items-center gap-3 text-fg-muted text-xs"
            role="alert"
          >
            <span>
              {t(
                error === 'load'
                  ? 'settings.aiCleanupLoadError'
                  : 'settings.aiCleanupSaveError',
              )}
            </span>
            {error === 'load' && (
              <button
                type="button"
                className="glass-control rounded-md px-2 py-1"
                onClick={() => void model.load()}
              >
                {t('common.retry')}
              </button>
            )}
          </div>
        )}
      </section>
    );
  },
);
