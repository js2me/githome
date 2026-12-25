import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, Show } from 'solid-js';
import { durationLabel } from '@/entities/gitlab-pipelines/model/duration-label';
import { pipelineJobAction } from '@/entities/gitlab-pipelines/model/pipeline-job-action';
import { pipelineStatusLabel } from '@/entities/gitlab-pipelines/ui';
import type { GitLabJobDC } from '@/shared/api/gitlab/data-contracts';
import { t } from '@/shared/lib/i18n';
import { PipelineDetailsDialogVM } from '../../../model/details-dialog';
import { PipelineJobAction } from '../jobs/pipeline-job-action';
import { PipelineJobRow } from '../jobs/pipeline-job-row';
export const PipelineJobItem = (props: {
  job: GitLabJobDC;
  showMetadata?: boolean;
  highlighted?: boolean;
}) => {
  const model = useViewModel(PipelineDetailsDialogVM);

  const pending = createMemo(() =>
    model.jobControls?.pendingAction(props.job.id),
  );
  const action = createMemo(
    () =>
      pending() ??
      pipelineJobAction(props.job, model.jobControls?.allowStatusFallback),
  );
  const schedule = createMemo(
    () => model.jobControls && model.playSchedule(props.job),
  );
  const scheduleLabel = () =>
    t(
      schedule()?.queued
        ? 'pipelines.cancelScheduledPlay'
        : 'pipelines.schedulePlay',
      {
        name: props.job.name,
      },
    );
  return (
    <PipelineJobRow
      job={props.job}
      selected={model.openedJob?.id === props.job.id}
      highlighted={props.highlighted}
      onOpen={(trigger) => model.openJob(props.job.id, trigger)}
      metadata={
        props.showMetadata && (
          <dl class="pipeline-jobs-metadata">
            <div>
              <dt class="sr-only">{t('pipelines.stage')}</dt>
              <dd>{props.job.stage}</dd>
            </div>
            <div>
              <dt class="sr-only">{t('pipelines.status')}</dt>
              <dd>{pipelineStatusLabel(props.job.status)}</dd>
            </div>
            <div>
              <dt class="sr-only">{t('pipelines.duration')}</dt>
              <dd>{durationLabel(props.job.duration) ?? '—'}</dd>
            </div>
          </dl>
        )
      }
      actions={
        (schedule() || (model.jobControls && action())) && (
          <div class="pipeline-job-actions flex shrink-0 items-center gap-1">
            <Show when={schedule()}>
              {(play) => (
                <button
                  type="button"
                  class="pipeline-graph-action"
                  aria-pressed={play().queued}
                  title={scheduleLabel()}
                  aria-label={scheduleLabel()}
                  disabled={
                    play().busy ||
                    (!play().queued &&
                      (model.jobControls?.blocked || Boolean(pending())))
                  }
                  onClick={play().toggle}
                >
                  <svg
                    class="block size-4"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    aria-hidden="true"
                  >
                    <circle cx="8" cy="8" r="6.25" />
                    <path d="M5.75 6.25 8 8" />
                    <path
                      class={
                        play().queued
                          ? 'origin-center [animation-duration:3s] motion-safe:not-pointer-coarse:animate-spin'
                          : undefined
                      }
                      d="M8 8V4"
                    />
                    <circle
                      cx="8"
                      cy="8"
                      r="1"
                      fill="currentColor"
                      stroke="none"
                    />
                  </svg>
                </button>
              )}
            </Show>
            <Show when={model.jobControls && action()}>
              {(jobAction) => (
                <PipelineJobAction
                  action={jobAction()}
                  target={{
                    job: props.job.name,
                  }}
                  busy={Boolean(pending())}
                  disabled={
                    model.jobControls?.blocked ||
                    Boolean(pending()) ||
                    (jobAction() === 'play' && schedule()?.queued)
                  }
                  onRun={() => void model.jobControls?.run([props.job])}
                />
              )}
            </Show>
          </div>
        )
      }
    />
  );
};
