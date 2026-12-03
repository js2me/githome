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
          controls &&
          action && (
            <PipelineJobAction
              action={action}
              target={{ job: job.name }}
              busy={Boolean(pending)}
              disabled={controls.blocked || Boolean(pending)}
              onRun={() => void controls.run([job])}
            />
          )
        }
      />
    );
  },
);
