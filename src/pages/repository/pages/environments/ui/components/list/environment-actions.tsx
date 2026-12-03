import {
  ArrowUpRightFromSquare,
  ChevronDown,
  EllipsisVertical,
  PlayFill,
  StopFill,
} from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { ProjectEnvironment } from '@/shared/api/gitlab/endpoints/environments/types';
import { httpLink } from '@/shared/api/gitlab/endpoints/merge-requests/environments/environment-links';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import type {
  EnvironmentOperation,
  EnvironmentsPageVM,
} from '../../../model/list/environments-page';
import { environmentLink } from './style';

const action =
  'inline-flex min-h-8 cursor-pointer list-none items-center justify-center gap-1 px-2.5 text-sm hover:bg-[var(--glass-hover)]';
const menu =
  'glass-overlay absolute end-0 z-20 mt-1 min-w-44 list-none rounded-lg p-1 text-start shadow-lg';
const option =
  'block w-full rounded-md px-2.5 py-1.5 text-start text-sm hover:bg-[var(--glass-hover)]';

export const EnvironmentActions = observer(
  ({
    item,
    model,
    open,
  }: {
    item: ProjectEnvironment;
    model: EnvironmentsPageVM;
    open: (operation: EnvironmentOperation) => void;
  }) => {
    if (!model.connection) return null;
    const base = normalizeGitlabBaseUrl(model.connection.gitlabUrl);
    const app = item.state !== 'stopped' && httpLink(item.external_url, base);
    const continuous = item.last_deployment;
    const actions = [
      ...(continuous?.manual_actions ?? []),
      ...(continuous?.scheduled_actions ?? []),
      ...(item.upcoming_deployment?.manual_actions ?? []),
    ].flatMap((job) => {
      const id = model.jobId(job, 'play');
      return id ? [{ id, name: job.name }] : [];
    });
    const retry =
      continuous?.deployable && model.jobId(continuous.deployable, 'retry');
    const terminal = httpLink(item.terminal_path, base);
    const canPin =
      item.cancel_auto_stop_path &&
      item.auto_stop_at &&
      Date.parse(item.auto_stop_at) > Date.now();
    const canDelete = item.can_delete && item.state === 'stopped';

    function select(
      event: React.MouseEvent<HTMLElement>,
      operation: EnvironmentOperation,
    ) {
      const details = event.currentTarget.closest('details');
      if (details) details.open = false;
      open(operation);
    }

    if (
      !app &&
      !actions.length &&
      !item.can_stop &&
      item.state !== 'stopping' &&
      !retry &&
      !item.can_force_stop &&
      !canDelete &&
      !terminal &&
      !canPin
    )
      return null;

    return (
      <div
        className="environments-action-group"
        aria-label={t('environments.actionsFor', { name: item.name })}
      >
        {app && (
          <a className={action} href={app} target="_blank" rel="noreferrer">
            <ArrowUpRightFromSquare className="size-4" aria-hidden />
            {t('environments.openApp')}
          </a>
        )}
        {actions.length > 0 && (
          <details className="relative">
            <summary
              className={action}
              aria-label={t('environments.deployTo', { name: item.name })}
            >
              <PlayFill className="size-3.5" aria-hidden />
              <ChevronDown className="size-3" aria-hidden />
            </summary>
            <ul className={menu}>
              {actions.map(({ id, name }) => (
                <li key={id}>
                  <button
                    type="button"
                    className={option}
                    disabled={model.pending}
                    onClick={(event) =>
                      select(event, {
                        kind: 'play',
                        environment: item,
                        jobId: id,
                        jobName: name,
                      })
                    }
                  >
                    {name}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
        {(item.can_stop || item.state === 'stopping') && (
          <button
            type="button"
            className={`${action} environments-stop`}
            disabled={model.pending || item.state === 'stopping'}
            aria-label={t('environments.stopNamed', { name: item.name })}
            title={t('environments.stopNamed', { name: item.name })}
            onClick={() => open({ kind: 'stop', environment: item })}
          >
            <StopFill className="size-4" aria-hidden />
          </button>
        )}
        {(retry || item.can_force_stop || canDelete || terminal || canPin) && (
          <details className="relative">
            <summary
              className={action}
              aria-label={t('environments.moreActions', { name: item.name })}
            >
              <EllipsisVertical className="size-4" aria-hidden />
            </summary>
            <ul className={menu}>
              {retry && (
                <li>
                  <button
                    type="button"
                    className={option}
                    disabled={model.pending}
                    onClick={(event) =>
                      select(event, {
                        kind: 'retry',
                        environment: item,
                        jobId: retry,
                        jobName: continuous?.deployable?.name ?? '',
                      })
                    }
                  >
                    {t('environments.redeploy')}
                  </button>
                </li>
              )}
              {canPin && (
                <li>
                  <button
                    type="button"
                    className={option}
                    disabled={model.pending}
                    onClick={(event) =>
                      select(event, { kind: 'pin', environment: item })
                    }
                  >
                    {t('environments.preventStop')}
                  </button>
                </li>
              )}
              {terminal && (
                <li>
                  <a
                    className={`${option} ${environmentLink}`}
                    href={terminal}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t('environments.terminal')}
                  </a>
                </li>
              )}
              {item.can_force_stop && (
                <li>
                  <button
                    type="button"
                    className={option}
                    disabled={model.pending}
                    onClick={(event) =>
                      select(event, { kind: 'force', environment: item })
                    }
                  >
                    {t('environments.forceStop')}
                  </button>
                </li>
              )}
              {canDelete && (
                <li>
                  <button
                    type="button"
                    className={option}
                    disabled={model.pending}
                    onClick={(event) =>
                      select(event, { kind: 'remove', environment: item })
                    }
                  >
                    {t('environments.delete')}
                  </button>
                </li>
              )}
            </ul>
          </details>
        )}
      </div>
    );
  },
);
