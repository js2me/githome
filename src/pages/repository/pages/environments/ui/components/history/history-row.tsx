import {
  ArrowRotateLeft,
  ArrowRotateRight,
  Gear,
  PlayFill,
} from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { Link } from 'mobx-route/react';
import { PipelineStatus } from '@/entities/gitlab-pipelines';
import type { EnvironmentDeployment } from '@/shared/api/gitlab/endpoints/environments/types';
import { t } from '@/shared/lib/i18n';
import type { DeploymentHistoryVM } from '../../../model/history/deployment-history';
import { HistoryAvatar } from './history-avatar';
import { HistoryCommit } from './history-commit';
import { HistoryJob } from './history-job';
import { HistoryTime } from './history-time';

export const HistoryRow = observer(
  ({
    item,
    base,
    model,
  }: {
    item: EnvironmentDeployment;
    base: string;
    model: DeploymentHistoryVM;
  }) => {
    const job = item.deployable;
    const href = model.links.deployment(item.id, model.target.environmentId);
    const waiting = [
      'created',
      'manual',
      'blocked',
      'pending',
      'scheduled',
    ].includes(item.status);
    const status = (
      <span className="deployment-status" data-status={item.status}>
        {waiting ? (
          <>
            <Gear className="size-3.5" aria-hidden />
            {t('environments.waiting')}
          </>
        ) : (
          <PipelineStatus status={item.status} />
        )}
      </span>
    );
    const retry = model.retry(item);
    const retryLabel = t(
      item.is_last ? 'environments.redeploy' : 'environments.rollback',
    );
    const RetryIcon = item.is_last ? ArrowRotateRight : ArrowRotateLeft;
    const actions = item.manual_actions?.flatMap((entry) => {
      const action = model.play(entry, item);
      return action ? [action] : [];
    });
    const finished = item.finished_at ?? (!waiting ? job?.finished_at : null);

    return (
      <tr>
        <td>
          {href ? (
            <Link className="hover:underline" href={href}>
              {status}
            </Link>
          ) : (
            status
          )}
        </td>
        <td>
          <strong
            aria-label={t('environments.deployment', {
              id: item.iid ?? item.id,
            })}
          >
            {item.iid ?? item.id}
          </strong>
        </td>
        <td>
          <HistoryAvatar
            actor={item.user}
            base={base}
            href={model.links.user(item.user)}
          />
        </td>
        <td>
          <HistoryCommit deployment={item} base={base} model={model} />
        </td>
        <td>
          <HistoryJob job={job} model={model} />
        </td>
        <td>
          <HistoryTime value={item.created_at} />
        </td>
        <td>
          <HistoryTime value={finished} />
        </td>
        <td>
          <div className="flex flex-wrap justify-end gap-1">
            {Boolean(actions?.length) && (
              <details className="relative">
                <summary
                  className="deployment-button list-none"
                  aria-label={t('environments.deploy')}
                >
                  <PlayFill className="size-4" aria-hidden />
                </summary>
                <ul className="glass-overlay absolute end-0 z-10 mt-1 min-w-36 rounded-lg p-1">
                  {actions?.map((action) => (
                    <li key={action.jobId}>
                      <button
                        type="button"
                        className="w-full whitespace-nowrap rounded px-2 py-1 text-start hover:bg-[var(--glass-hover)]"
                        disabled={model.pending}
                        onClick={(event) => {
                          const menu = event.currentTarget.closest('details');
                          if (menu) menu.open = false;
                          model.select(action);
                        }}
                      >
                        {action.name}
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {retry && (
              <button
                className="deployment-button"
                type="button"
                title={retryLabel}
                aria-label={retryLabel}
                disabled={model.pending}
                onClick={() => model.select(retry)}
              >
                <RetryIcon className="size-4" aria-hidden />
              </button>
            )}
          </div>
        </td>
      </tr>
    );
  },
);
