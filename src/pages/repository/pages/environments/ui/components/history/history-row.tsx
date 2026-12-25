import { createMemo } from 'solid-js';
import { PipelineStatus } from '@/entities/gitlab-pipelines';
import type { EnvironmentDeployment } from '@/shared/api/gitlab/endpoints/environments/types';
import { t } from '@/shared/lib/i18n';
import {
  ArrowRotateLeft,
  ArrowRotateRight,
  Gear,
  PlayFill,
} from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import type { DeploymentHistoryVM } from '../../../model/history/deployment-history';
import { HistoryAvatar } from './history-avatar';
import { HistoryCommit } from './history-commit';
import { HistoryJob } from './history-job';
import { HistoryTime } from './history-time';
export const HistoryRow = (props: {
  item: EnvironmentDeployment;
  base: string;
  model: DeploymentHistoryVM;
}) => {
  const model = props.model;

  const href = createMemo(() =>
    model.links.deployment(props.item.id, model.target.environmentId),
  );
  const waiting = createMemo(() =>
    ['created', 'manual', 'blocked', 'pending', 'scheduled'].includes(
      props.item.status,
    ),
  );
  const status = (
    <span class="deployment-status" data-status={props.item.status}>
      {waiting() ? (
        <>
          <Gear className="size-3.5" aria-hidden="true" />
          {t('environments.waiting')}
        </>
      ) : (
        <PipelineStatus status={props.item.status} />
      )}
    </span>
  );
  const retry = createMemo(() => model.retry(props.item));
  const retryLabel = createMemo(() =>
    t(props.item.is_last ? 'environments.redeploy' : 'environments.rollback'),
  );
  const RetryIcon = props.item.is_last ? ArrowRotateRight : ArrowRotateLeft;
  const actions = createMemo(() =>
    props.item.manual_actions?.flatMap((entry) => {
      const action = model.play(entry, props.item);
      return action ? [action] : [];
    }),
  );
  return (
    <tr>
      <td>
        {href() ? (
          <Link className="hover:underline" href={href()}>
            {status}
          </Link>
        ) : (
          status
        )}
      </td>
      <td>
        <strong
          aria-label={t('environments.deployment', {
            id: props.item.iid ?? props.item.id,
          })}
        >
          {props.item.iid ?? props.item.id}
        </strong>
      </td>
      <td>
        <HistoryAvatar
          actor={props.item.user}
          base={props.base}
          href={model.links.user(props.item.user)}
        />
      </td>
      <td>
        <HistoryCommit
          deployment={props.item}
          base={props.base}
          model={model}
        />
      </td>
      <td>
        <HistoryJob job={props.item.deployable} model={model} />
      </td>
      <td>
        <HistoryTime value={props.item.created_at} />
      </td>
      <td>
        <HistoryTime
          value={
            props.item.finished_at ??
            (!waiting() ? props.item.deployable?.finished_at : null)
          }
        />
      </td>
      <td>
        <div class="flex flex-wrap justify-end gap-1">
          {Boolean(actions()?.length) && (
            <details class="relative">
              <summary
                class="deployment-button list-none"
                aria-label={t('environments.deploy')}
              >
                <PlayFill className="size-4" aria-hidden="true" />
              </summary>
              <ul class="glass-overlay absolute end-0 z-10 mt-1 min-w-36 rounded-lg p-1">
                {actions()?.map((action) => (
                  <li>
                    <button
                      type="button"
                      class="w-full whitespace-nowrap rounded px-2 py-1 text-start hover:bg-[var(--glass-hover)]"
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
          {retry() && (
            <button
              class="deployment-button"
              type="button"
              title={retryLabel()}
              aria-label={retryLabel()}
              disabled={model.pending}
              onClick={() => model.select(retry()!)}
            >
              <RetryIcon className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
};
