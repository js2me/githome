import { ArrowUpRightFromSquare, Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { Link } from 'mobx-route/react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { DeploymentHistory } from '../../../../../../../environments/ui/components/history/deployment-history';
import type { MergeRequestEnvironments } from '../../../../model/pipelines/merge-request-environments';
import './mr-environment-history-popover.css';

export const MrEnvironmentHistoryPopover = observer(
  ({ model }: { model: MergeRequestEnvironments }) => {
    const history = model.history;
    if (!history) return null;
    const { environment, target, error } = history;
    const href = model.historyHref;

    return (
      <dialog
        className="glass-overlay mr-environment-history-popover"
        aria-label={t('environments.historyFor', { name: environment.name })}
        ref={model.attachHistoryPanel}
        onClose={() => model.closeHistory()}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || event.defaultPrevented) return;
          event.preventDefault();
          model.closeHistory();
        }}
      >
        <header className="flex items-start justify-between gap-2 border-[var(--glass-border)] border-b px-3 py-2">
          <div className="min-w-0">
            <h2 className="font-semibold text-sm">
              {t('environments.history')}
            </h2>
            <p
              className="truncate text-fg-muted text-xs"
              title={environment.name}
            >
              {environment.name}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {href && (
              <Link
                className="deployment-button text-fg-link"
                href={href}
                title={t('environments.openEnvironment')}
                aria-label={t('environments.openEnvironment')}
              >
                <ArrowUpRightFromSquare className="size-3.5" aria-hidden />
              </Link>
            )}
            <button
              className="deployment-button"
              data-environment-history-close
              type="button"
              aria-label={t('environments.close')}
              onClick={() => model.closeHistory()}
            >
              <Xmark className="size-4" aria-hidden />
            </button>
          </div>
        </header>
        <div className="mr-environment-history-body min-h-0 px-2 py-1.5">
          {target ? (
            <DeploymentHistory target={target} workspace={model.workspace} />
          ) : error ? (
            <StatusMessage error>{t('environments.loadError')}</StatusMessage>
          ) : (
            <StatusMessage>{t('common.loading')}</StatusMessage>
          )}
        </div>
      </dialog>
    );
  },
);
