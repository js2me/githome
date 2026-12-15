import { observer } from 'mobx-react-lite';
import { durationLabel } from '@/entities/gitlab-pipelines/model/duration-label';
import { pipelineJobAction } from '@/entities/gitlab-pipelines/model/pipeline-job-action';
import { pipelineStatusLabel } from '@/entities/gitlab-pipelines/ui';
import type { GitLabJobDC } from '@/shared/api/gitlab/data-contracts';
import { t } from '@/shared/lib/i18n';
import type { PipelineDetailsDialogVM } from '../../../model/details-dialog';
import { PipelineJobAction } from '../jobs/pipeline-job-action';
import { PipelineJobRow } from '../jobs/pipeline-job-row';

export const PipelineJobItem = observer(
  ({
    model,
    job,
    highlighted,
    showMetadata = false,
  }: {
    model: PipelineDetailsDialogVM;
    job: GitLabJobDC;
    showMetadata?: boolean;
    highlighted?: boolean;
  }) => {
    const controls = model.jobControls;
    const pending = controls?.pendingAction(job.id);
    const action =
      pending ?? pipelineJobAction(job, controls?.allowStatusFallback);
    const schedule = controls && model.playSchedule(job);
    const scheduleLabel = t(
      schedule?.queued
        ? 'pipelines.cancelScheduledPlay'
        : 'pipelines.schedulePlay',
      { name: job.name },
    );
    return (
      <PipelineJobRow
        job={job}
        selected={model.openedJob?.id === job.id}
        highlighted={highlighted}
        onOpen={(trigger) => model.openJob(job.id, trigger)}
        metadata={
          showMetadata && (
            <dl className="pipeline-jobs-metadata">
              <div>
                <dt className="sr-only">{t('pipelines.stage')}</dt>
                <dd>{job.stage}</dd>
              </div>
              <div>
                <dt className="sr-only">{t('pipelines.status')}</dt>
                <dd>{pipelineStatusLabel(job.status)}</dd>
              </div>
              <div>
                <dt className="sr-only">{t('pipelines.duration')}</dt>
                <dd>{durationLabel(job.duration) ?? '—'}</dd>
              </div>
            </dl>
          )
        }
        actions={
          (schedule || (controls && action)) && (
            <div className="pipeline-job-actions flex shrink-0 items-center gap-1">
              {schedule && (
                <button
                  type="button"
                  className="pipeline-graph-action"
                  aria-pressed={schedule.queued}
                  title={scheduleLabel}
                  aria-label={scheduleLabel}
                  disabled={
                    schedule.busy ||
                    (!schedule.queued &&
                      (controls?.blocked || Boolean(pending)))
                  }
                  onClick={schedule.toggle}
                >
                  <svg
                    className="block size-4"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    aria-hidden
                  >
                    <circle cx="8" cy="8" r="6.25" />
                    <path d="M5.75 6.25 8 8" />
                    <path
                      className={
                        schedule.queued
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
              {controls && action && (
                <PipelineJobAction
                  action={action}
                  target={{ job: job.name }}
                  busy={Boolean(pending)}
                  disabled={
                    controls.blocked ||
                    Boolean(pending) ||
                    (action === 'play' && schedule?.queued)
                  }
                  onRun={() => void controls.run([job])}
                />
              )}
            </div>
          )
        }
      />
    );
  },
);
