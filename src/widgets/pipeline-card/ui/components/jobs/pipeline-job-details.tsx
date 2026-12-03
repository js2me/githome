import { ArrowUpRightFromSquare } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { durationLabel, PipelineStatus } from '@/entities/gitlab-pipelines';
import type { GitLabJobDC } from '@/shared/api/gitlab';
import { getLocale, t } from '@/shared/lib/i18n';
import type { JobLogSource } from '../../../model/job-log';
import { PipelineCopyButton } from '../copy-button';
import { JobLog } from './job-log';

const describeTime = (value: string) =>
  new Date(value).toLocaleString(getLocale(), {
    dateStyle: 'short',
    timeStyle: 'short',
  });

export const PipelineJobDetails = observer(
  ({
    projectId,
    job,
    logSource,
    attempts,
  }: {
    projectId?: number;
    job: GitLabJobDC;
    logSource?: JobLogSource;
    attempts?: ReactNode;
  }) => {
    const duration = durationLabel(job.duration);
    const queued = durationLabel(job.queued_duration);
    const runner = job.runner?.description || job.runner?.name;
    const isTrigger = job.kind === 'trigger';
    const isExternal = job.kind === 'external';
    const downstreamPipeline = job.downstream_pipeline;
    const metadata = [
      { label: t('pipelines.duration'), value: duration },
      { label: t('pipelines.jobQueuedDuration'), value: queued },
      { label: t('pipelines.jobRunner'), value: runner },
      {
        label: t('pipelines.jobStartedAt'),
        value: job.started_at && (
          <time dateTime={job.started_at}>{describeTime(job.started_at)}</time>
        ),
      },
      {
        label: t('pipelines.jobFinishedAt'),
        value: job.finished_at && (
          <time dateTime={job.finished_at}>
            {describeTime(job.finished_at)}
          </time>
        ),
      },
    ];

    return (
      <section className="min-w-0 space-y-3 rounded-xl border border-[var(--glass-border)] p-3">
        <header className="flex flex-wrap items-center gap-2">
          <h3 className="min-w-0 font-semibold text-sm [overflow-wrap:anywhere]">
            {job.name}
          </h3>
          <PipelineStatus status={job.status} />
          {isTrigger && (
            <span className="rounded-full bg-info-surface px-1.5 text-fg-link text-xs">
              {t('pipelines.trigger')}
            </span>
          )}
          {job.web_url &&
            (logSource ||
              isTrigger ||
              isExternal ||
              job.status === 'manual' ||
              job.action === 'play') && (
              <a
                href={job.web_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-fg-link text-xs hover:underline"
              >
                {t(logSource ? 'forge.openJobLog' : 'common.openInGitLab')}
                <ArrowUpRightFromSquare className="size-3" aria-hidden />
              </a>
            )}
          {job.web_url && (
            <PipelineCopyButton
              key={job.id}
              className="glass-control ml-auto inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 font-semibold text-xs"
              value={job.web_url}
              label={t('pipelines.copyJobLink')}
            />
          )}
        </header>
        {attempts}
        {metadata.some(({ value }) => value) && (
          <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs [overflow-wrap:anywhere] [&_dt]:text-fg-muted">
            {metadata.flatMap(({ label, value }) =>
              value
                ? [
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>,
                  ]
                : [],
            )}
          </dl>
        )}
        {job.failure_reason && (
          <p className="text-fg-muted text-xs [overflow-wrap:anywhere]">
            {t('pipelines.failureReason')}{' '}
            {job.failure_reason.replaceAll('_', ' ')}
          </p>
        )}
        {isTrigger
          ? downstreamPipeline && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <PipelineStatus status={downstreamPipeline.status} />
                {downstreamPipeline.web_url ? (
                  <a
                    href={downstreamPipeline.web_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-fg-link hover:underline"
                  >
                    {t('pipelines.pipelineNumber', {
                      id: downstreamPipeline.id,
                    })}
                    <ArrowUpRightFromSquare className="size-3" aria-hidden />
                  </a>
                ) : (
                  t('pipelines.pipelineNumber', { id: downstreamPipeline.id })
                )}
              </div>
            )
          : !isExternal && (
              <JobLog
                key={job.id}
                projectId={projectId}
                source={logSource}
                jobId={job.id}
                name={job.name}
                status={job.status}
              />
            )}
      </section>
    );
  },
);
