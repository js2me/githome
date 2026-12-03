import { observer } from 'mobx-react-lite';
import {
  durationLabel,
  pipelineJobAction,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines';
import type { GitLabJobDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import type { PipelineDetailsDialogVM } from '../../../model/details-dialog';
import { PipelineJobAction } from '../jobs/pipeline-job-action';
import { PipelineJobRow } from '../jobs/pipeline-job-row';

export const PipelineJobItem = observer(
  ({
    model,
    job,
    detailsId,
    highlighted,
    showMetadata = false,
  }: {
    model: PipelineDetailsDialogVM;
    job: GitLabJobDC;
    detailsId: string;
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
        expanded={model.openedJob?.id === job.id}
        detailsId={detailsId}
        highlighted={highlighted}
        onToggle={() => model.toggleJob(job.id)}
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
