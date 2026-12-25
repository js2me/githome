import { useViewModel } from 'mobx-view-model-solid';
import { pipelineStatusLabel } from '@/entities/gitlab-pipelines/ui';
import { t } from '@/shared/lib/i18n';
import { PipelineDetailsDialogVM } from '../../../model/details-dialog';
export const PipelineJobAttempts = () => {
  const model = useViewModel(PipelineDetailsDialogVM);

  return (
    <>
      {model.jobAttempts.length > 0 && model.selectedJob && (
        <div class="flex flex-wrap items-center gap-2 text-xs">
          <label class="flex min-w-0 flex-wrap items-center gap-2 text-fg-muted">
            {t('pipelines.jobAttempts')}
            <select
              class="glass-control min-h-8 min-w-0 max-w-full rounded-md px-2"
              aria-label={t('pipelines.jobAttempts')}
              value={model.selectedJob.id}
              disabled={model.jobAttempts.length === 1}
              onChange={(event) =>
                model.selectJobAttempt(Number(event.target.value))
              }
            >
              {model.jobAttempts.map((job, index) => (
                <option value={job.id}>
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
          {model.jobHistory.isLoading && (
            <span role="status">{t('common.loading')}</span>
          )}
          {model.jobHistory.error && (
            <button
              class="text-fg-link underline"
              type="button"
              title={model.jobHistory.error.message}
              onClick={() => void model.jobHistory.refetch()}
            >
              {t('common.retry')}
            </button>
          )}
        </div>
      )}
    </>
  );
};
