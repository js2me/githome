import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines/ui';
import type { PipelineEnvironment } from '@/shared/api/gitlab/endpoints/merge-requests/environments/types';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import {
  ArrowUpRightFromSquare,
  PlayFill,
  StopFill,
} from '@/shared/lib/solid/icons';
import { Timestamp } from '@/widgets/request-review/ui/components/header/timestamp';
import type { MergeRequestEnvironments } from '../../../../model/pipelines/merge-request-environments';
export const MrPipelineEnvironment = (_props: {
  environment: PipelineEnvironment;
  model: MergeRequestEnvironments;
}) => {
  const model = _props.model;
  const pending = derived(() => model.isPending(_props.environment));
  const deployed = derived(
    () =>
      _props.environment.status === 'success' ||
      (!_props.environment.status && !!_props.environment.deployedAt),
  );
  const timestamp = derived(
    () => deployed.value && _props.environment.deployedAt,
  );
  const manual = derived(
    () =>
      Boolean(_props.environment.deploy) ||
      _props.environment.status === 'manual',
  );
  const displayStatus = derived(() =>
    manual.value
      ? 'manual'
      : deployed.value
        ? 'success'
        : _props.environment.status,
  );
  const deployLabel = derived(() =>
    t('pipelines.deployToEnvironment', {
      name: _props.environment.name,
    }),
  );
  const appLabel = derived(() =>
    t(
      deployed.value
        ? 'pipelines.viewEnvironmentApp'
        : 'pipelines.viewLatestEnvironmentApp',
    ),
  );
  const stopLabel = derived(() =>
    t('pipelines.stopEnvironment', {
      name: _props.environment.name,
    }),
  );
  const internalHref = derived(() => model.environmentHref(_props.environment));
  const environmentHref = derived(
    () => internalHref.value ?? _props.environment.href,
  );
  const link = derived(() =>
    environmentHref.value ? (
      <a
        class="truncate text-fg-link hover:underline"
        href={environmentHref.value}
        title={_props.environment.name}
        aria-haspopup="dialog"
        aria-expanded={model.history?.environment.id === _props.environment.id}
        onClick={(event) => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
            return;
          event.preventDefault();
          void model.openEnvironment(_props.environment, event.currentTarget);
        }}
      >
        {_props.environment.name}
      </a>
    ) : (
      <strong class="truncate font-medium" title={_props.environment.name}>
        {_props.environment.name}
      </strong>
    ),
  );
  return (
    <li class="mr-pipeline-environment" aria-busy={pending.value || undefined}>
      <div class="flex min-w-0 items-center gap-1.5">
        {displayStatus.value && (
          <span class="relative z-2 @2xl:hidden shrink-0">
            <PipelineStatus status={displayStatus.value} iconOnly compact />
          </span>
        )}
        {(manual.value || deployed.value) && (
          <span class="@2xl:inline hidden shrink-0">
            {t(
              manual.value
                ? 'pipelines.environmentManual'
                : 'pipelines.environmentDeployed',
            )}
          </span>
        )}
        {link.value}
        {!manual.value && !deployed.value && _props.environment.status && (
          <span class="@2xl:inline hidden shrink-0 text-fg-muted">
            {pipelineStatusLabel(_props.environment.status)}
          </span>
        )}
        {timestamp.value && (
          <span class="relative z-2 @2xs:inline hidden shrink-0 text-fg-muted">
            <Timestamp value={timestamp.value} />
          </span>
        )}
      </div>
      {(_props.environment.deploy ||
        _props.environment.appUrl ||
        _props.environment.stop) && (
        <div class="flex shrink-0 items-center gap-1.5">
          {_props.environment.deploy && (
            <button
              type="button"
              class="glass-control mr-pipeline-environment-action"
              aria-label={deployLabel.value}
              title={deployLabel.value}
              disabled={pending.value}
              onClick={() => void model.run('deploy', _props.environment)}
            >
              <PlayFill className="size-3.5" aria-hidden="true" />
              <span
                class={
                  timestamp.value ? '@sm:inline hidden' : '@xs:inline hidden'
                }
              >
                {t('pipelines.deploy')}
              </span>
            </button>
          )}
          {_props.environment.appUrl && (
            <a
              class="glass-control mr-pipeline-environment-action"
              href={_props.environment.appUrl}
              aria-label={appLabel.value}
              title={appLabel.value}
              target="_blank"
              rel="noreferrer"
            >
              <span class="@lg:inline hidden">{appLabel.value}</span>
              <ArrowUpRightFromSquare className="size-3.5" aria-hidden="true" />
            </a>
          )}
          {_props.environment.stop && (
            <button
              type="button"
              class="glass-control mr-pipeline-environment-action"
              aria-label={stopLabel.value}
              title={stopLabel.value}
              disabled={pending.value}
              onClick={() => void model.run('stop', _props.environment)}
            >
              <StopFill className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </li>
  );
};
