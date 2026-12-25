import { Show } from 'solid-js';
import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines/ui';
import type { PipelineEnvironment } from '@/shared/api/gitlab/endpoints/merge-requests/environments/types';
import { t } from '@/shared/lib/i18n';
import {
  ArrowUpRightFromSquare,
  PlayFill,
  StopFill,
} from '@/shared/lib/solid/icons';
import { Timestamp } from '@/widgets/request-review/ui/components/header/timestamp';
import type { MergeRequestEnvironments } from '../../../../model/pipelines/merge-request-environments';
export const MrPipelineEnvironment = (props: {
  environment: PipelineEnvironment;
  model: MergeRequestEnvironments;
}) => {
  const model = props.model;
  const pending = () => model.isPending(props.environment);
  const deployed = () =>
    props.environment.status === 'success' ||
    (!props.environment.status && !!props.environment.deployedAt);
  const timestamp = () => deployed() && props.environment.deployedAt;
  const manual = () =>
    Boolean(props.environment.deploy) || props.environment.status === 'manual';
  const deployLabel = () =>
    t('pipelines.deployToEnvironment', {
      name: props.environment.name,
    });
  const appLabel = () =>
    t(
      deployed()
        ? 'pipelines.viewEnvironmentApp'
        : 'pipelines.viewLatestEnvironmentApp',
    );
  const stopLabel = () =>
    t('pipelines.stopEnvironment', {
      name: props.environment.name,
    });
  const environmentHref = () =>
    model.environmentHref(props.environment) ?? props.environment.href;

  return (
    <li class="mr-pipeline-environment" aria-busy={pending() || undefined}>
      <div class="flex min-w-0 items-center gap-1.5">
        <Show
          when={
            manual()
              ? 'manual'
              : deployed()
                ? 'success'
                : props.environment.status
          }
        >
          {(status) => (
            <span class="relative z-2 @2xl:hidden shrink-0">
              <PipelineStatus status={status()} iconOnly compact />
            </span>
          )}
        </Show>
        {(manual() || deployed()) && (
          <span class="@2xl:inline hidden shrink-0">
            {t(
              manual()
                ? 'pipelines.environmentManual'
                : 'pipelines.environmentDeployed',
            )}
          </span>
        )}
        {environmentHref() ? (
          <a
            class="truncate text-fg-link hover:underline"
            href={environmentHref()}
            title={props.environment.name}
            aria-haspopup="dialog"
            aria-expanded={
              model.history?.environment.id === props.environment.id
            }
            onClick={(event) => {
              if (
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey ||
                event.altKey
              )
                return;
              event.preventDefault();
              void model.openEnvironment(
                props.environment,
                event.currentTarget,
              );
            }}
          >
            {props.environment.name}
          </a>
        ) : (
          <strong class="truncate font-medium" title={props.environment.name}>
            {props.environment.name}
          </strong>
        )}
        {!manual() && !deployed() && props.environment.status && (
          <span class="@2xl:inline hidden shrink-0 text-fg-muted">
            {pipelineStatusLabel(props.environment.status)}
          </span>
        )}
        <Show when={timestamp()}>
          {(date) => (
            <span class="relative z-2 @2xs:inline hidden shrink-0 text-fg-muted">
              <Timestamp value={date()} />
            </span>
          )}
        </Show>
      </div>
      {(props.environment.deploy ||
        props.environment.appUrl ||
        props.environment.stop) && (
        <div class="flex shrink-0 items-center gap-1.5">
          {props.environment.deploy && (
            <button
              type="button"
              class="glass-control mr-pipeline-environment-action"
              aria-label={deployLabel()}
              title={deployLabel()}
              disabled={pending()}
              onClick={() => void model.run('deploy', props.environment)}
            >
              <PlayFill className="size-3.5" aria-hidden="true" />
              <span
                class={timestamp() ? '@sm:inline hidden' : '@xs:inline hidden'}
              >
                {t('pipelines.deploy')}
              </span>
            </button>
          )}
          {props.environment.appUrl && (
            <a
              class="glass-control mr-pipeline-environment-action"
              href={props.environment.appUrl}
              aria-label={appLabel()}
              title={appLabel()}
              target="_blank"
              rel="noreferrer"
            >
              <span class="@lg:inline hidden">{appLabel()}</span>
              <ArrowUpRightFromSquare className="size-3.5" aria-hidden="true" />
            </a>
          )}
          {props.environment.stop && (
            <button
              type="button"
              class="glass-control mr-pipeline-environment-action"
              aria-label={stopLabel()}
              title={stopLabel()}
              disabled={pending()}
              onClick={() => void model.run('stop', props.environment)}
            >
              <StopFill className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </li>
  );
};
