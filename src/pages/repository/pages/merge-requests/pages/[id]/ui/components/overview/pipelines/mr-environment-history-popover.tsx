import { t } from '@/shared/lib/i18n';
import { bindElement, derived } from '@/shared/lib/solid/dom';
import { ArrowUpRightFromSquare, Xmark } from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { DeploymentHistory } from '../../../../../../../environments/ui/components/history/deployment-history';
import type { MergeRequestEnvironments } from '../../../../model/pipelines/merge-request-environments';
import './mr-environment-history-popover.css';
export const MrEnvironmentHistoryPopover = ({
  model,
}: {
  model: MergeRequestEnvironments;
}) => {
  const history = derived(() => model.history);
  return (
    <>
      {(() => {
        if (!history.value) return null;
        const { environment, target, error } = history.value;
        const href = model.historyHref;
        return (
          <dialog
            class="glass-overlay mr-environment-history-popover"
            aria-label={t('environments.historyFor', {
              name: environment.name,
            })}
            ref={(element) =>
              bindElement(element, () => model.attachHistoryPanel)
            }
            onClose={() => model.closeHistory()}
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || event.defaultPrevented) return;
              event.preventDefault();
              model.closeHistory();
            }}
          >
            <header class="flex items-start justify-between gap-2 border-[var(--glass-border)] border-b px-3 py-2">
              <div class="min-w-0">
                <h2 class="font-semibold text-sm">
                  {t('environments.history')}
                </h2>
                <p
                  class="truncate text-fg-muted text-xs"
                  title={environment.name}
                >
                  {environment.name}
                </p>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                {href && (
                  <Link
                    className="deployment-button text-fg-link"
                    href={href}
                    title={t('environments.openEnvironment')}
                    aria-label={t('environments.openEnvironment')}
                  >
                    <ArrowUpRightFromSquare
                      className="size-3.5"
                      aria-hidden="true"
                    />
                  </Link>
                )}
                <button
                  class="deployment-button"
                  data-environment-history-close
                  type="button"
                  aria-label={t('environments.close')}
                  onClick={() => model.closeHistory()}
                >
                  <Xmark className="size-4" aria-hidden="true" />
                </button>
              </div>
            </header>
            <div class="mr-environment-history-body min-h-0 px-2 py-1.5">
              {target ? (
                <DeploymentHistory
                  target={target}
                  workspace={model.workspace}
                />
              ) : error ? (
                <StatusMessage error>
                  {t('environments.loadError')}
                </StatusMessage>
              ) : (
                <StatusMessage>{t('common.loading')}</StatusMessage>
              )}
            </div>
          </dialog>
        );
      })()}
    </>
  );
};
