import { observer } from 'mobx-react-lite';
import { pipelineStatusLabel } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import type { PipelineDetailsDialogVM } from '../../../model/details-dialog';

export const PipelineJobAttempts = observer(
  ({ model }: { model: PipelineDetailsDialogVM }) => {
    const { jobAttempts, selectedJob, jobHistory } = model;
    if (!jobAttempts.length || !selectedJob) return null;

    return (
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <label className="flex min-w-0 flex-wrap items-center gap-2 text-fg-muted">
          {t('pipelines.jobAttempts')}
          <select
            className="glass-control min-h-8 min-w-0 max-w-full rounded-md px-2"
            aria-label={t('pipelines.jobAttempts')}
            value={selectedJob.id}
            disabled={jobAttempts.length === 1}
            onChange={(event) =>
              model.selectJobAttempt(Number(event.target.value))
            }
          >
            {jobAttempts.map((job, index) => (
              <option key={job.id} value={job.id}>
                {t(
                  index === 0 && !job.retried
                    ? 'pipelines.currentAttempt'
                    : 'pipelines.retriedAttempt',
                )}
                {` #${job.id} · ${pipelineStatusLabel(job.status)}`}
              </option>
            ))}
          </select>
        </label>
        {jobHistory.isLoading && (
          <span role="status">{t('common.loading')}</span>
        )}
        {jobHistory.error && (
          <button
            className="text-fg-link underline"
            type="button"
            title={jobHistory.error.message}
            onClick={() => void jobHistory.refetch()}
          >
            {t('common.retry')}
          </button>
        )}
      </div>
    );
  },
);
