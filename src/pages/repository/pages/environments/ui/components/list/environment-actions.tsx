import type { ProjectEnvironment } from '@/shared/api/gitlab/endpoints/environments/types';
import { httpLink } from '@/shared/api/gitlab/endpoints/merge-requests/environments/environment-links';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import type { ElementEvent } from '@/shared/lib/solid/dom';
import {
  ArrowUpRightFromSquare,
  ChevronDown,
  EllipsisVertical,
  PlayFill,
  StopFill,
} from '@/shared/lib/solid/icons';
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
export const EnvironmentActions = (_props: {
  item: ProjectEnvironment;
  model: EnvironmentsPageVM;
  open: (operation: EnvironmentOperation) => void;
}) => {
  const model = _props.model;
  return (
    <>
      {(() => {
        if (!model.connection) return null;
        const base = normalizeGitlabBaseUrl(model.connection.gitlabUrl);
        const app =
          _props.item.state !== 'stopped' &&
          httpLink(_props.item.external_url, base);
        const continuous = _props.item.last_deployment;
        const actions = [
          ...(continuous?.manual_actions ?? []),
          ...(continuous?.scheduled_actions ?? []),
          ...(_props.item.upcoming_deployment?.manual_actions ?? []),
        ].flatMap((job) => {
          const id = model.jobId(job, 'play');
          return id
            ? [
                {
                  id,
                  name: job.name,
                },
              ]
            : [];
        });
        const retry =
          continuous?.deployable && model.jobId(continuous.deployable, 'retry');
        const terminal = httpLink(_props.item.terminal_path, base);
        const canPin =
          _props.item.cancel_auto_stop_path &&
          _props.item.auto_stop_at &&
          Date.parse(_props.item.auto_stop_at) > Date.now();
        const canDelete =
          _props.item.can_delete && _props.item.state === 'stopped';
        function select(
          event: ElementEvent<MouseEvent, HTMLElement>,
          operation: EnvironmentOperation,
        ) {
          const details = event.currentTarget.closest('details');
          if (details) details.open = false;
          _props.open(operation);
        }
        if (
          !app &&
          !actions.length &&
          !_props.item.can_stop &&
          _props.item.state !== 'stopping' &&
          !retry &&
          !_props.item.can_force_stop &&
          !canDelete &&
          !terminal &&
          !canPin
        )
          return null;
        return (
          <div
            class="environments-action-group"
            aria-label={t('environments.actionsFor', {
              name: _props.item.name,
            })}
          >
            {app && (
              <a class={action} href={app} target="_blank" rel="noreferrer">
                <ArrowUpRightFromSquare className="size-4" aria-hidden="true" />
                {t('environments.openApp')}
              </a>
            )}
            {actions.length > 0 && (
              <details class="relative">
                <summary
                  class={action}
                  aria-label={t('environments.deployTo', {
                    name: _props.item.name,
                  })}
                >
                  <PlayFill className="size-3.5" aria-hidden="true" />
                  <ChevronDown className="size-3" aria-hidden="true" />
                </summary>
                <ul class={menu}>
                  {actions.map(({ id, name }) => (
                    <li>
                      <button
                        type="button"
                        class={option}
                        disabled={model.pending}
                        onClick={(event) =>
                          select(event, {
                            kind: 'play',
                            environment: _props.item,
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
            {(_props.item.can_stop || _props.item.state === 'stopping') && (
              <button
                type="button"
                class={`${action} environments-stop`}
                disabled={model.pending || _props.item.state === 'stopping'}
                aria-label={t('environments.stopNamed', {
                  name: _props.item.name,
                })}
                title={t('environments.stopNamed', {
                  name: _props.item.name,
                })}
                onClick={() =>
                  _props.open({
                    kind: 'stop',
                    environment: _props.item,
                  })
                }
              >
                <StopFill className="size-4" aria-hidden="true" />
              </button>
            )}
            {(retry ||
              _props.item.can_force_stop ||
              canDelete ||
              terminal ||
              canPin) && (
              <details class="relative">
                <summary
                  class={action}
                  aria-label={t('environments.moreActions', {
                    name: _props.item.name,
                  })}
                >
                  <EllipsisVertical className="size-4" aria-hidden="true" />
                </summary>
                <ul class={menu}>
                  {retry && (
                    <li>
                      <button
                        type="button"
                        class={option}
                        disabled={model.pending}
                        onClick={(event) =>
                          select(event, {
                            kind: 'retry',
                            environment: _props.item,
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
                        class={option}
                        disabled={model.pending}
                        onClick={(event) =>
                          select(event, {
                            kind: 'pin',
                            environment: _props.item,
                          })
                        }
                      >
                        {t('environments.preventStop')}
                      </button>
                    </li>
                  )}
                  {terminal && (
                    <li>
                      <a
                        class={`${option} ${environmentLink}`}
                        href={terminal}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t('environments.terminal')}
                      </a>
                    </li>
                  )}
                  {_props.item.can_force_stop && (
                    <li>
                      <button
                        type="button"
                        class={option}
                        disabled={model.pending}
                        onClick={(event) =>
                          select(event, {
                            kind: 'force',
                            environment: _props.item,
                          })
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
                        class={option}
                        disabled={model.pending}
                        onClick={(event) =>
                          select(event, {
                            kind: 'remove',
                            environment: _props.item,
                          })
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
      })()}
    </>
  );
};
