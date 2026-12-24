import { PipelineStatus } from '@/entities/gitlab-pipelines';
import type { EnvironmentDeployment } from '@/shared/api/gitlab/endpoints/environments/types';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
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
export const HistoryRow = (_props: {
  item: EnvironmentDeployment;
  base: string;
  model: DeploymentHistoryVM;
}) => {
  const model = _props.model;
  const job = derived(() => _props.item.deployable);
  const href = derived(() =>
    model.links.deployment(_props.item.id, model.target.environmentId),
  );
  const waiting = derived(() =>
    ['created', 'manual', 'blocked', 'pending', 'scheduled'].includes(
      _props.item.status,
    ),
  );
  const status = (
    <span class="deployment-status" data-status={_props.item.status}>
      {waiting.value ? (
        <>
          <Gear className="size-3.5" aria-hidden="true" />
          {t('environments.waiting')}
        </>
      ) : (
        <PipelineStatus status={_props.item.status} />
      )}
    </span>
  );
  const retry = derived(() => model.retry(_props.item));
  const retryLabel = derived(() =>
    t(_props.item.is_last ? 'environments.redeploy' : 'environments.rollback'),
  );
  const RetryIcon = _props.item.is_last ? ArrowRotateRight : ArrowRotateLeft;
  const actions = derived(() =>
    _props.item.manual_actions?.flatMap((entry) => {
      const action = model.play(entry, _props.item);
      return action ? [action] : [];
    }),
  );
  const finished = derived(
    () =>
      _props.item.finished_at ??
      (!waiting.value ? job.value?.finished_at : null),
  );
  return (
    <tr>
      <td>
        {href.value ? (
          <Link className="hover:underline" href={href.value}>
            {status}
          </Link>
        ) : (
          status
        )}
      </td>
      <td>
        <strong
          aria-label={t('environments.deployment', {
            id: _props.item.iid ?? _props.item.id,
          })}
        >
          {_props.item.iid ?? _props.item.id}
        </strong>
      </td>
      <td>
        <HistoryAvatar
          actor={_props.item.user}
          base={_props.base}
          href={model.links.user(_props.item.user)}
        />
      </td>
      <td>
        <HistoryCommit
          deployment={_props.item}
          base={_props.base}
          model={model}
        />
      </td>
      <td>
        <HistoryJob job={job.value} model={model} />
      </td>
      <td>
        <HistoryTime value={_props.item.created_at} />
      </td>
      <td>
        <HistoryTime value={finished.value} />
      </td>
      <td>
        <div class="flex flex-wrap justify-end gap-1">
          {Boolean(actions.value?.length) && (
            <details class="relative">
              <summary
                class="deployment-button list-none"
                aria-label={t('environments.deploy')}
              >
                <PlayFill className="size-4" aria-hidden="true" />
              </summary>
              <ul class="glass-overlay absolute end-0 z-10 mt-1 min-w-36 rounded-lg p-1">
                {actions.value?.map((action) => (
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
          {retry.value && (
            <button
              class="deployment-button"
              type="button"
              title={retryLabel.value}
              aria-label={retryLabel.value}
              disabled={model.pending}
              onClick={() => model.select(retry.value!)}
            >
              <RetryIcon className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
};
