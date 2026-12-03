import { ArrowUpRightFromSquare, PlayFill, StopFill } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { pipelineStatusLabel } from '@/entities/gitlab-pipelines';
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
    const manual = Boolean(deploy) || status === 'manual';

    const internalHref = model.environmentHref(environment);
    const environmentHref = internalHref ?? href;
    const link = environmentHref ? (
      <a
        className="text-fg-link hover:underline"
        href={environmentHref}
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
      <strong className="font-medium">{name}</strong>
    );

    return (
      <li className="mr-pipeline-environment" aria-busy={pending || undefined}>
        <div className="min-w-0 [overflow-wrap:anywhere]">
          {manual || deployed ? (
            <>
              {t(
                manual
                  ? 'pipelines.environmentManual'
                  : 'pipelines.environmentDeployed',
              )}{' '}
              {link}
            </>
          ) : (
            <>
              {link}
              {status && (
                <span className="ms-1.5 text-fg-muted">
                  {pipelineStatusLabel(status)}
                </span>
              )}
            </>
          )}
          {deployed && deployedAt && (
            <span className="ms-1.5 text-fg-muted">
              <Timestamp value={deployedAt} />
            </span>
          )}
        </div>
        {(deploy || appUrl || stop) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {deploy && (
              <button
                type="button"
                className="glass-control mr-pipeline-environment-action"
                aria-label={t('pipelines.deployToEnvironment', { name })}
                disabled={pending}
                onClick={() => void model.run('deploy', environment)}
              >
                <PlayFill className="size-3.5" aria-hidden />
                {t('pipelines.deploy')}
              </button>
            )}
            {appUrl && (
              <a
                className="glass-control mr-pipeline-environment-action"
                href={appUrl}
                target="_blank"
                rel="noreferrer"
              >
                {t(
                  deployed
                    ? 'pipelines.viewEnvironmentApp'
                    : 'pipelines.viewLatestEnvironmentApp',
                )}
                <ArrowUpRightFromSquare className="size-3" aria-hidden />
              </a>
            )}
            {stop && (
              <button
                type="button"
                className="glass-control mr-pipeline-environment-action"
                aria-label={t('pipelines.stopEnvironment', { name })}
                title={t('pipelines.stopEnvironment', { name })}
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
