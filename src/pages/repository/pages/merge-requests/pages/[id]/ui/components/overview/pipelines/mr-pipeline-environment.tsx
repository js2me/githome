import { ArrowUpRightFromSquare, PlayFill, StopFill } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines/ui';
import type { PipelineEnvironment } from '@/shared/api/gitlab/endpoints/merge-requests/environments/types';
import { t } from '@/shared/lib/i18n';
import { Timestamp } from '@/widgets/request-review/ui/components/header/timestamp';
import type { MergeRequestEnvironments } from '../../../../model/pipelines/merge-request-environments';

export const MrPipelineEnvironment = observer(
  ({
    environment,
    model,
  }: {
    environment: PipelineEnvironment;
    model: MergeRequestEnvironments;
  }) => {
    const { href, name, appUrl, status, deployedAt, deploy, stop } =
      environment;
    const pending = model.isPending(environment);
    const deployed = status === 'success' || (!status && !!deployedAt);
    const timestamp = deployed && deployedAt;
    const manual = Boolean(deploy) || status === 'manual';
    const displayStatus = manual ? 'manual' : deployed ? 'success' : status;
    const deployLabel = t('pipelines.deployToEnvironment', { name });
    const appLabel = t(
      deployed
        ? 'pipelines.viewEnvironmentApp'
        : 'pipelines.viewLatestEnvironmentApp',
    );
    const stopLabel = t('pipelines.stopEnvironment', { name });

    const internalHref = model.environmentHref(environment);
    const environmentHref = internalHref ?? href;
    const link = environmentHref ? (
      <a
        className="truncate text-fg-link hover:underline"
        href={environmentHref}
        title={name}
        aria-haspopup="dialog"
        aria-expanded={model.history?.environment.id === environment.id}
        onClick={(event) => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
            return;
          event.preventDefault();
          void model.openEnvironment(environment, event.currentTarget);
        }}
      >
        {name}
      </a>
    ) : (
      <strong className="truncate font-medium" title={name}>
        {name}
      </strong>
    );

    return (
      <li className="mr-pipeline-environment" aria-busy={pending || undefined}>
        <div className="flex min-w-0 items-center gap-1.5">
          {displayStatus && (
            <span className="relative z-2 @2xl:hidden shrink-0">
              <PipelineStatus status={displayStatus} iconOnly compact />
            </span>
          )}
          {(manual || deployed) && (
            <span className="@2xl:inline hidden shrink-0">
              {t(
                manual
                  ? 'pipelines.environmentManual'
                  : 'pipelines.environmentDeployed',
              )}
            </span>
          )}
          {link}
          {!manual && !deployed && status && (
            <span className="@2xl:inline hidden shrink-0 text-fg-muted">
              {pipelineStatusLabel(status)}
            </span>
          )}
          {timestamp && (
            <span className="relative z-2 @2xs:inline hidden shrink-0 text-fg-muted">
              <Timestamp value={timestamp} />
            </span>
          )}
        </div>
        {(deploy || appUrl || stop) && (
          <div className="flex shrink-0 items-center gap-1.5">
            {deploy && (
              <button
                type="button"
                className="glass-control mr-pipeline-environment-action"
                aria-label={deployLabel}
                title={deployLabel}
                disabled={pending}
                onClick={() => void model.run('deploy', environment)}
              >
                <PlayFill className="size-3.5" aria-hidden />
                <span
                  className={
                    timestamp ? '@sm:inline hidden' : '@xs:inline hidden'
                  }
                >
                  {t('pipelines.deploy')}
                </span>
              </button>
            )}
            {appUrl && (
              <a
                className="glass-control mr-pipeline-environment-action"
                href={appUrl}
                aria-label={appLabel}
                title={appLabel}
                target="_blank"
                rel="noreferrer"
              >
                <span className="@lg:inline hidden">{appLabel}</span>
                <ArrowUpRightFromSquare className="size-3.5" aria-hidden />
              </a>
            )}
            {stop && (
              <button
                type="button"
                className="glass-control mr-pipeline-environment-action"
                aria-label={stopLabel}
                title={stopLabel}
                disabled={pending}
                onClick={() => void model.run('stop', environment)}
              >
                <StopFill className="size-3.5" aria-hidden />
              </button>
            )}
          </div>
        )}
      </li>
    );
  },
);
