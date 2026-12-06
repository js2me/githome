import { ArrowUpRightFromSquare, Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import { durationLabel } from '@/entities/gitlab-pipelines/model/duration-label';
import { PipelineStatus } from '@/entities/gitlab-pipelines/ui';
import { getLocale, t } from '@/shared/lib/i18n';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import type { PipelineDetailsDialogVM } from '../../../model/details-dialog';
import { JobLog } from '../jobs/job-log';
import { PipelineJobAttempts } from '../jobs/pipeline-job-attempts';
import './pipeline-job-dialog.css';

const describeTime = (value: string) =>
  new Date(value).toLocaleString(getLocale(), {
    dateStyle: 'short',
    timeStyle: 'short',
  });

export const PipelineJobDialog = observer(
  ({ model }: { model: PipelineDetailsDialogVM }) => {
    const titleId = useId();
    const { projectId, selectedJob: job } = model;
    if (!job) return null;

    const { jobLogSource } = model.payload;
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
      <GlassDialog
        ref={model.jobDialog}
        aria-labelledby={titleId}
        onClose={model.clearJobSelection}
        className="pipeline-job-dialog max-h-none max-w-none overflow-hidden p-0 open:flex open:flex-col"
      >
        <header className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2 border-[var(--glass-border)] border-b px-4 py-3 sm:flex sm:gap-3 sm:px-5 sm:py-4">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <h2
              id={titleId}
              className="min-w-0 font-semibold text-lg [overflow-wrap:anywhere]"
            >
              {job.name}
            </h2>
            <PipelineStatus status={job.status} />
            {isTrigger && (
              <span className="rounded-full bg-info-surface px-1.5 text-fg-link text-xs">
                {t('pipelines.trigger')}
              </span>
            )}
          </div>
          {job.web_url && (
            <div className="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
              {jobLogSource && (
                <a
                  href={job.web_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-fg-link text-xs hover:underline"
                >
                  {t('forge.openJobLog')}
                  <ArrowUpRightFromSquare className="size-3" aria-hidden />
                </a>
              )}
              <CopyButton
                key={job.id}
                className="glass-control inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 text-start font-semibold text-xs"
                value={job.web_url}
                label={t('pipelines.copyJobLink')}
              />
            </div>
          )}
          <button
            ref={model.jobCloseButton}
            type="button"
            className="glass-control col-start-2 row-start-1 grid size-8 shrink-0 place-items-center rounded-lg"
            aria-label={t('common.close')}
            onClick={model.closeJob}
          >
            <Xmark className="size-4" aria-hidden />
          </button>
        </header>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5 sm:py-4">
          <div className="shrink-0 space-y-3 empty:hidden">
            <PipelineJobAttempts model={model} />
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
          </div>
          {isTrigger
            ? downstreamPipeline && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <PipelineStatus status={downstreamPipeline.status} />
                  {t('pipelines.pipelineNumber', { id: downstreamPipeline.id })}
                  {downstreamPipeline.web_url && (
                    <CopyButton
                      className="glass-control grid size-7 place-items-center rounded-md"
                      value={downstreamPipeline.web_url}
                      iconOnly
                    />
                  )}
                </div>
              )
            : !isExternal && (
                <JobLog
                  key={job.id}
                  dialogFilterRef={model.jobLogFilter}
                  projectId={projectId}
                  source={jobLogSource}
                  jobId={job.id}
                  name={job.name}
                  status={job.status}
                  aiJob={{
                    job,
                    attemptIds: model.jobAttempts.map(({ id }) => id),
                    projectPath: model.projectPath,
                    pipelineId: model.pipelineId,
                    pipeline: model.pipeline,
                  }}
                />
              )}
        </div>
      </GlassDialog>
    );
  },
);
