import { createMemo } from 'solid-js';
import { releasesUrl } from '@/shared/lib/app-update/github-release';
import type { AppUpdateStatus } from '@/shared/lib/app-update/types';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { ArrowUpRightFromSquare } from '@/shared/lib/solid/icons';
import { Select } from '@/shared/ui/select/ui';
import type { AppUpdates } from '../../model/app-updates';

const updateActions: Partial<Record<AppUpdateStatus, MessageKey>> = {
  checking: 'updates.checking',
  available: 'updates.downloadUpdate',
  downloading: 'updates.downloading',
  ready: 'updates.installAndRestart',
  installing: 'updates.installing',
};
export const AppUpdatePanel = ({ model }: { model: AppUpdates }) => {
  const rollbackOptions = createMemo(() =>
    typeof model.rollbackVersions !== 'string' &&
    model.rollbackVersions.length > 0
      ? model.rollbackVersions.map((target) => ({
          id: target,
          label: target,
          selected:
            model.state.isDowngrade && model.state.nextVersion === target,
          onSelect: () => void model.downgrade(target),
        }))
      : [
          {
            id: 'status',
            label: (
              <span role="status" class="max-w-36 whitespace-normal">
                {t(
                  model.rollbackVersions === 'error'
                    ? 'updates.downgradeFetchFailed'
                    : model.rollbackVersions === 'loading'
                      ? 'updates.checkingGithubReleases'
                      : 'updates.noPreviousRelease',
                )}
              </span>
            ),
          },
        ],
  );
  const statusText = () => {
    const state = model.state;
    if (state.messageKey) return t(state.messageKey);
    switch (state.status) {
      case 'idle':
        return t('updates.checkWhetherANewerVersionOfGithome');
      case 'checking':
        return t('updates.checkingGithubReleases');
      case 'available':
        return t(
          state.isDowngrade
            ? 'updates.previousVersionAvailable'
            : 'updates.theUpdateIsReadyToDownload',
        );
      case 'downloading':
        return t('updates.downloadingUpdate', { v1: state.progress ?? 0 });
      case 'ready':
        return t(
          state.isDowngrade
            ? 'updates.previousVersionReady'
            : 'updates.theUpdateIsDownloadedAndReadyTo',
        );
      case 'installing':
        return t('updates.finishingTheInstallation');
      case 'current':
        return t('updates.youHaveTheLatestVersion');
      default:
        return '';
    }
  };
  return (
    <section aria-labelledby="settings-updates">
      <h3 id="settings-updates" class="font-semibold text-lg">
        {t('updates.githomeUpdates')}
      </h3>
      <p class="mt-1 mb-5 text-fg-muted text-sm">
        {t('updates.latestStableVersionFromGithubReleases')}
      </p>

      <div class="glass-panel rounded-xl p-4 sm:p-5">
        <dl class="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt class="text-fg-muted">{t('updates.installedVersion')}</dt>
            <dd class="mt-1 font-mono font-semibold">{model.state.version}</dd>
          </div>
          {model.state.nextVersion && (
            <div>
              <dt class="text-fg-muted">
                {t(
                  model.state.isDowngrade
                    ? 'updates.previousVersion'
                    : 'updates.newVersion',
                )}
              </dt>
              <dd class="mt-1 font-mono font-semibold">
                {model.state.nextVersion}
              </dd>
            </div>
          )}
        </dl>

        <div class="mt-4 border-border-default border-t pt-4">
          <p
            role="status"
            class={
              model.state.status === 'error'
                ? 'text-red-700 text-sm dark:text-red-300'
                : 'text-fg-muted text-sm'
            }
          >
            {statusText()}
          </p>

          {model.state.status === 'downloading' && (
            <progress
              aria-label={t('updates.updateDownloadProgress')}
              class="mt-3 h-2 w-full accent-brand"
              max={100}
              value={model.state.progress ?? 0}
            />
          )}

          <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
            <button
              type="button"
              disabled={model.isBusy}
              onClick={() => void model.perform()}
              class="glass-primary rounded-lg px-3.5 py-2 font-semibold text-sm"
            >
              {model.isAndroid && model.state.status === 'ready'
                ? t('updates.installUpdate')
                : model.state.isDowngrade && model.state.status === 'available'
                  ? t('updates.downloadPreviousVersion')
                  : t(
                      updateActions[model.state.status] ??
                        'updates.checkForUpdates',
                    )}
            </button>
            {model.state.canDowngrade && model.state.status !== 'ready' && (
              <Select
                menuLabel={t('updates.downgrade')}
                menuAlign="start"
                size="s"
                triggerClassName="gap-1.5 rounded-lg px-3.5 py-2 font-semibold text-sm"
                disabled={model.isBusy}
                onOpenChange={model.loadRollbackVersions}
                options={rollbackOptions()}
              />
            )}
            <a
              href={releasesUrl}
              target="_blank"
              rel="noreferrer"
              class="inline-flex items-center gap-1.5 font-semibold text-fg-link text-sm hover:underline"
            >
              {t('updates.githubReleases')}
              <ArrowUpRightFromSquare className="size-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
