import { mergeProps } from 'solid-js';
import { durationLabel } from '@/entities/gitlab-pipelines/model/duration-label';
import { pipelineJobAction } from '@/entities/gitlab-pipelines/model/pipeline-job-action';
import { pipelineStatusLabel } from '@/entities/gitlab-pipelines/ui';
import type { GitLabJobDC } from '@/shared/api/gitlab/data-contracts';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import type { PipelineDetailsDialogVM } from '../../../model/details-dialog';
import { PipelineJobAction } from '../jobs/pipeline-job-action';
import { PipelineJobRow } from '../jobs/pipeline-job-row';
export const PipelineJobItem = (_props: {
  model: PipelineDetailsDialogVM;
  job: GitLabJobDC;
  showMetadata?: boolean;
  highlighted?: boolean;
}) => {
  const _values = mergeProps(
    {
      showMetadata: false,
    },
    _props,
  );
  const model = _values.model;
  const controls = derived(() => model.jobControls);
  const pending = derived(() => controls.value?.pendingAction(_values.job.id));
  const action = derived(
    () =>
      pending.value ??
      pipelineJobAction(_values.job, controls.value?.allowStatusFallback),
  );
  const schedule = derived(
    () => controls.value && model.playSchedule(_values.job),
  );
  const scheduleLabel = derived(() =>
    t(
      schedule.value?.queued
        ? 'pipelines.cancelScheduledPlay'
        : 'pipelines.schedulePlay',
      {
        name: _values.job.name,
      },
    ),
  );
  return (
    <PipelineJobRow
      job={_values.job}
      selected={model.openedJob?.id === _values.job.id}
      highlighted={_values.highlighted}
      onOpen={(trigger) => model.openJob(_values.job.id, trigger)}
      metadata={
        _values.showMetadata && (
          <dl class="pipeline-jobs-metadata">
            <div>
              <dt class="sr-only">{t('pipelines.stage')}</dt>
              <dd>{_values.job.stage}</dd>
            </div>
            <div>
              <dt class="sr-only">{t('pipelines.status')}</dt>
              <dd>{pipelineStatusLabel(_values.job.status)}</dd>
            </div>
            <div>
              <dt class="sr-only">{t('pipelines.duration')}</dt>
              <dd>{durationLabel(_values.job.duration) ?? '—'}</dd>
            </div>
          </dl>
        )
      }
      actions={
        (schedule.value || (controls.value && action.value)) && (
          <div class="pipeline-job-actions flex shrink-0 items-center gap-1">
            {schedule.value && (
              <button
                type="button"
                class="pipeline-graph-action"
                aria-pressed={schedule.value.queued}
                title={scheduleLabel.value}
                aria-label={scheduleLabel.value}
                disabled={
                  schedule.value.busy ||
                  (!schedule.value.queued &&
                    (controls.value?.blocked || Boolean(pending.value)))
                }
                onClick={schedule.value.toggle}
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
                      schedule.value.queued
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
            {controls.value && action.value && (
              <PipelineJobAction
                action={action.value}
                target={{
                  job: _values.job.name,
                }}
                busy={Boolean(pending.value)}
                disabled={
                  controls.value.blocked ||
                  Boolean(pending.value) ||
                  (action.value === 'play' && schedule.value?.queued)
                }
                onRun={() => void controls.value!.run([_values.job])}
              />
            )}
          </div>
        )
      }
    />
  );
};
