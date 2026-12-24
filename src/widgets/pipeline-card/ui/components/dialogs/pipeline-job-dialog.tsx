import { createUniqueId, For } from 'solid-js';
import { durationLabel } from '@/entities/gitlab-pipelines/model/duration-label';
import { PipelineStatus } from '@/entities/gitlab-pipelines/ui';
import { getLocale, t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ArrowUpRightFromSquare, Xmark } from '@/shared/lib/solid/icons';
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
export const PipelineJobDialog = ({
  model,
}: {
  model: PipelineDetailsDialogVM;
}) => {
  const titleId = createUniqueId();
  return (
    <>
      {(() => {
        if (!model.selectedJob) return null;
        const duration = durationLabel(model.selectedJob.duration);
        const queued = durationLabel(model.selectedJob.queued_duration);
        const runner =
          model.selectedJob.runner?.description ||
          model.selectedJob.runner?.name;
        const isTrigger = model.selectedJob.kind === 'trigger';
        const isExternal = model.selectedJob.kind === 'external';
        const downstreamPipeline = model.selectedJob.downstream_pipeline;
        const metadata = [
          {
            label: t('pipelines.duration'),
            value: duration,
          },
          {
            label: t('pipelines.jobQueuedDuration'),
            value: queued,
          },
          {
            label: t('pipelines.jobRunner'),
            value: runner,
          },
          {
            label: t('pipelines.jobStartedAt'),
            value: model.selectedJob.started_at && (
              <time dateTime={model.selectedJob.started_at}>
                {describeTime(model.selectedJob.started_at)}
              </time>
            ),
          },
          {
            label: t('pipelines.jobFinishedAt'),
            value: model.selectedJob.finished_at && (
              <time dateTime={model.selectedJob.finished_at}>
                {describeTime(model.selectedJob.finished_at)}
              </time>
            ),
          },
        ];
        return (
          <GlassDialog
            ref={model.jobDialog}
            aria-labelledby={titleId}
            onClose={model.handleJobClose}
            className="pipeline-job-dialog max-h-none max-w-none overflow-hidden p-0 open:flex open:flex-col"
          >
            <header class="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2 border-[var(--glass-border)] border-b px-4 py-3 sm:flex sm:gap-3 sm:px-5 sm:py-4">
              <div class="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <h2
                  id={titleId}
                  class="min-w-0 font-semibold text-lg [overflow-wrap:anywhere]"
                >
                  {model.selectedJob.name}
                </h2>
                <PipelineStatus status={model.selectedJob.status} />
                {isTrigger && (
                  <span class="rounded-full bg-info-surface px-1.5 text-fg-link text-xs">
                    {t('pipelines.trigger')}
                  </span>
                )}
              </div>
              {model.selectedJob.web_url && (
                <div class="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
                  {model.payload.jobLogSource && (
                    <a
                      href={model.selectedJob.web_url}
                      target="_blank"
                      rel="noreferrer"
                      class="inline-flex items-center gap-1 text-fg-link text-xs hover:underline"
                    >
                      {t('forge.openJobLog')}
                      <ArrowUpRightFromSquare
                        className="size-3"
                        aria-hidden="true"
                      />
                    </a>
                  )}
                  <For each={[model.selectedJob.id]}>
                    {() => (
                      <CopyButton
                        className="glass-control inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 text-start font-semibold text-xs"
                        value={model.selectedJob!.web_url!}
                        label={t('pipelines.copyJobLink')}
                      />
                    )}
                  </For>
                </div>
              )}
              <button
                ref={(element) =>
                  bindElement(element, () => model.jobCloseButton)
                }
                type="button"
                class="glass-control col-start-2 row-start-1 grid size-8 shrink-0 place-items-center rounded-lg"
                aria-label={t('common.close')}
                onClick={model.closeJob}
              >
                <Xmark className="size-4" aria-hidden="true" />
              </button>
            </header>
            <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5 sm:py-4">
              <div class="shrink-0 space-y-3 empty:hidden">
                <PipelineJobAttempts model={model} />
                {metadata.some(({ value }) => value) && (
                  <dl class="flex flex-wrap gap-x-4 gap-y-1 text-xs [overflow-wrap:anywhere] [&_dt]:text-fg-muted">
                    {metadata.flatMap(({ label, value }) =>
                      value
                        ? [
                            <div>
                              <dt>{label}</dt>
                              <dd>{value}</dd>
                            </div>,
                          ]
                        : [],
                    )}
                  </dl>
                )}
                {model.selectedJob.failure_reason && (
                  <p class="text-fg-muted text-xs [overflow-wrap:anywhere]">
                    {t('pipelines.failureReason')}{' '}
                    {model.selectedJob.failure_reason.replaceAll('_', ' ')}
                  </p>
                )}
              </div>
              {isTrigger
                ? downstreamPipeline && (
                    <div class="flex flex-wrap items-center gap-2 text-xs">
                      <PipelineStatus status={downstreamPipeline.status} />
                      {t('pipelines.pipelineNumber', {
                        id: downstreamPipeline.id,
                      })}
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
                    <For each={[model.selectedJob.id]}>
                      {() => (
                        <JobLog
                          dialogFilterRef={model.jobLogFilter}
                          projectId={model.projectId}
                          source={model.payload.jobLogSource}
                          jobId={model.selectedJob!.id}
                          name={model.selectedJob!.name}
                          status={model.selectedJob!.status}
                          aiJob={{
                            job: model.selectedJob!,
                            attemptIds: model.jobAttempts.map(({ id }) => id),
                            projectPath: model.projectPath,
                            pipelineId: model.pipelineId,
                            pipeline: model.pipeline,
                          }}
                        />
                      )}
                    </For>
                  )}
            </div>
          </GlassDialog>
        );
      })()}
    </>
  );
};
