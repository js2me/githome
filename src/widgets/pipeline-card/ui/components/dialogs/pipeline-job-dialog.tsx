import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, Show } from 'solid-js';
import { durationLabel } from '@/entities/gitlab-pipelines/model/duration-label';
import { PipelineStatus } from '@/entities/gitlab-pipelines/ui';
import { getLocale, t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ArrowUpRightFromSquare, Xmark } from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { PipelineDetailsDialogVM } from '../../../model/details-dialog';
import { JobLog } from '../jobs/job-log';
import { PipelineJobAttempts } from '../jobs/pipeline-job-attempts';
import './pipeline-job-dialog.css';

const describeTime = (value: string) =>
  new Date(value).toLocaleString(getLocale(), {
    dateStyle: 'short',
    timeStyle: 'short',
  });
export const PipelineJobDialog = () => {
  const model = useViewModel(PipelineDetailsDialogVM);

  const titleId = createUniqueId();
  return (
    <Show when={model.selectedJob}>
      {(job) => {
        const isTrigger = () => job().kind === 'trigger';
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
                  {job().name}
                </h2>
                <PipelineStatus status={job().status} />
                {isTrigger() && (
                  <span class="rounded-full bg-info-surface px-1.5 text-fg-link text-xs">
                    {t('pipelines.trigger')}
                  </span>
                )}
              </div>
              {job().web_url && (
                <div class="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
                  {model.payload.jobLogSource && (
                    <a
                      href={job().web_url}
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
                  <Show when={job().id} keyed>
                    <CopyButton
                      className="glass-control inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 text-start font-semibold text-xs"
                      value={job().web_url!}
                      label={t('pipelines.copyJobLink')}
                    />
                  </Show>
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
                <PipelineJobAttempts />
                <dl class="flex flex-wrap gap-x-4 gap-y-1 text-xs [overflow-wrap:anywhere] empty:hidden [&_dt]:text-fg-muted">
                  <Show when={durationLabel(job().duration)}>
                    {(value) => (
                      <div>
                        <dt>{t('pipelines.duration')}</dt>
                        <dd>{value()}</dd>
                      </div>
                    )}
                  </Show>
                  <Show when={durationLabel(job().queued_duration)}>
                    {(value) => (
                      <div>
                        <dt>{t('pipelines.jobQueuedDuration')}</dt>
                        <dd>{value()}</dd>
                      </div>
                    )}
                  </Show>
                  <Show when={job().runner?.description || job().runner?.name}>
                    {(value) => (
                      <div>
                        <dt>{t('pipelines.jobRunner')}</dt>
                        <dd>{value()}</dd>
                      </div>
                    )}
                  </Show>
                  <Show when={job().started_at}>
                    {(time) => (
                      <div>
                        <dt>{t('pipelines.jobStartedAt')}</dt>
                        <dd>
                          <time dateTime={time()}>{describeTime(time())}</time>
                        </dd>
                      </div>
                    )}
                  </Show>
                  <Show when={job().finished_at}>
                    {(time) => (
                      <div>
                        <dt>{t('pipelines.jobFinishedAt')}</dt>
                        <dd>
                          <time dateTime={time()}>{describeTime(time())}</time>
                        </dd>
                      </div>
                    )}
                  </Show>
                </dl>
                {job().failure_reason && (
                  <p class="text-fg-muted text-xs [overflow-wrap:anywhere]">
                    {t('pipelines.failureReason')}{' '}
                    {job().failure_reason?.replaceAll('_', ' ')}
                  </p>
                )}
              </div>
              {isTrigger() ? (
                <Show when={job().downstream_pipeline}>
                  {(pipeline) => (
                    <div class="flex flex-wrap items-center gap-2 text-xs">
                      <PipelineStatus status={pipeline().status} />
                      {t('pipelines.pipelineNumber', {
                        id: pipeline().id,
                      })}
                      {pipeline().web_url && (
                        <CopyButton
                          className="glass-control grid size-7 place-items-center rounded-md"
                          value={pipeline().web_url}
                          iconOnly
                        />
                      )}
                    </div>
                  )}
                </Show>
              ) : (
                job().kind !== 'external' && (
                  <Show when={job().id} keyed>
                    <JobLog
                      dialogFilterRef={model.jobLogFilter}
                      projectId={model.projectId}
                      source={model.payload.jobLogSource}
                      jobId={job().id}
                      name={job().name}
                      status={job().status}
                      aiJob={{
                        job: job(),
                        attemptIds: model.jobAttempts.map(({ id }) => id),
                        projectPath: model.projectPath,
                        pipelineId: model.pipelineId,
                        pipeline: model.pipeline,
                      }}
                    />
                  </Show>
                )
              )}
            </div>
          </GlassDialog>
        );
      }}
    </Show>
  );
};
