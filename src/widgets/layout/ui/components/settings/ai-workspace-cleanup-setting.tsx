import { AI_CLEANUP_MAX_DAYS } from '@/shared/lib/ai/types';
import { getLocale, t } from '@/shared/lib/i18n';
import type { AiWorkspaceCleanupSettings } from '../../../model/integrations/ai-workspace-cleanup-settings';

const dayInput =
  'glass-control min-w-0 rounded-lg px-3 py-2 text-sm text-fg-default';
export const AiWorkspaceCleanupSetting = ({
  model,
}: {
  model: AiWorkspaceCleanupSettings;
}) => {
  return (
    <>
      {(() => {
        if (!model.available) return null;
        const lastRun =
          model.settings?.lastRunAt !== undefined
            ? new Date(model.settings.lastRunAt)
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
            class="grid gap-3 px-4 py-4"
            aria-labelledby="ai-workspace-cleanup"
          >
            <div>
              <h4 id="ai-workspace-cleanup" class="font-semibold text-sm">
                {t('settings.aiCleanupTitle')}
              </h4>
              <p class="mt-1 text-fg-muted text-xs">
                {t('settings.aiCleanupDescription')}
              </p>
            </div>

            {model.settings && (
              <>
                <label class="flex items-center justify-between gap-3 font-semibold text-sm">
                  {t('settings.aiCleanupEnable')}
                  <input
                    type="checkbox"
                    class="size-4 shrink-0 accent-brand"
                    checked={model.settings.enabled}
                    disabled={model.loading || model.saving}
                    onChange={(event) =>
                      void model.setEnabled(event.currentTarget.checked)
                    }
                  />
                </label>
                <form
                  class="grid gap-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void model.saveDays();
                  }}
                >
                  <div class="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                    <label class="grid min-w-0 gap-1 text-fg-muted text-xs">
                      {t('settings.aiCleanupIntervalDays')}
                      <input
                        type="number"
                        min={1}
                        max={AI_CLEANUP_MAX_DAYS}
                        step={1}
                        required
                        class={dayInput}
                        value={model.intervalDays}
                        disabled={model.loading || model.saving}
                        onInput={(event) =>
                          model.setIntervalDays(event.currentTarget.value)
                        }
                      />
                    </label>
                    <label class="grid min-w-0 gap-1 text-fg-muted text-xs">
                      {t('settings.aiCleanupIdleDays')}
                      <input
                        type="number"
                        min={1}
                        max={AI_CLEANUP_MAX_DAYS}
                        step={1}
                        required
                        class={dayInput}
                        value={model.maxIdleDays}
                        disabled={model.loading || model.saving}
                        onInput={(event) =>
                          model.setMaxIdleDays(event.currentTarget.value)
                        }
                      />
                    </label>
                  </div>
                  {model.changed && !model.validDays && (
                    <p class="text-fg-muted text-xs">
                      {t('settings.aiCleanupDayRange', {
                        max: AI_CLEANUP_MAX_DAYS,
                      })}
                    </p>
                  )}
                  <div class="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      class="glass-control rounded-lg px-3 py-2 font-semibold text-sm"
                      disabled={!model.canSave}
                    >
                      {t(model.saving ? 'common.saving' : 'common.save')}
                    </button>
                    <p class="text-fg-muted text-xs">
                      {lastRunLabel
                        ? t('settings.aiCleanupLastRun', {
                            date: lastRunLabel,
                          })
                        : t('settings.aiCleanupNeverRun')}
                    </p>
                  </div>
                </form>
              </>
            )}

            {model.loading && (
              <p class="text-fg-muted text-xs" role="status">
                {t('common.loading')}
              </p>
            )}
            {model.error && (
              <div
                class="flex flex-wrap items-center gap-3 text-fg-muted text-xs"
                role="alert"
              >
                <span>
                  {t(
                    model.error === 'load'
                      ? 'settings.aiCleanupLoadError'
                      : 'settings.aiCleanupSaveError',
                  )}
                </span>
                {model.error === 'load' && (
                  <button
                    type="button"
                    class="glass-control rounded-md px-2 py-1"
                    onClick={() => void model.load()}
                  >
                    {t('common.retry')}
                  </button>
                )}
              </div>
            )}
          </section>
        );
      })()}
    </>
  );
};
