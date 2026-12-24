import { createMemo, For } from 'solid-js';
import { pipelineStatusLabel } from '@/entities/gitlab-pipelines/ui';
import { t } from '@/shared/lib/i18n';
import type { PipelineDetailsDialogVM } from '../../../model/details-dialog';
import { PipelineJobItem } from '../graph/pipeline-job-item';
import { PipelineRelations } from '../graph/pipeline-relations';
import { PipelineStageGraph } from '../pipeline-stage-graph';
export const PipelineJobsPanel = ({
  model,
}: {
  model: PipelineDetailsDialogVM;
}) => {
  const isRelated = () => Boolean(model.related.target);
  const gitlab = () => model.payload.projectId != null;
  const showList = () => model.tab === 'jobs' || model.tab === 'failed';

  const historyError = () =>
    model.tab === 'jobs' ? model.jobHistory.error?.message : undefined;
  const error = createMemo(() =>
    [
      isRelated() ? model.related.error : model.payload.error,
      historyError(),
      model.scheduledPlayError,
    ]
      .filter(Boolean)
      .join('\n'),
  );
  const loading = () =>
    (isRelated() ? model.related.loading : model.payload.loading) &&
    !model.jobs.length;
  const jobHistoryLoading = () =>
    model.tab === 'jobs' && model.jobHistory.isLoading;
  return (
    <>
      {(loading() || jobHistoryLoading()) && (
        <p role="status" class="text-fg-muted text-sm">
          {t('pipelines.loadingJobs')}
        </p>
      )}
      {error() && (
        <p
          role="alert"
          class="whitespace-pre-line text-[var(--color-danger-fg)] text-sm"
        >
          {error()}
        </p>
      )}
      {!showList() && (
        <For each={[`relations/${model.runKey}`]}>
          {() => <PipelineRelations model={model} />}
        </For>
      )}
      {!loading() &&
        !jobHistoryLoading() &&
        !error() &&
        !model.hasPipelineGraph &&
        !model.tabJobs.length && (
          <p class="text-fg-muted text-sm">
            {t('pipelines.thisPipelineHasNoJobs')}
          </p>
        )}
      {(model.payload.manager || gitlab()) && model.tabJobs.length > 0 && (
        <div class="pipeline-manager-tools">
          <input
            class="glass-input min-w-0 rounded-md px-2.5 py-1.5 text-sm"
            type="search"
            aria-label={t('pipelines.filterJobs')}
            placeholder={t('pipelines.filterJobs')}
            value={model.jobSearch}
            onInput={(event) => model.setJobSearch(event.target.value)}
          />
          {model.tab !== 'failed' && (
            <select
              class="glass-control min-w-0 rounded-md px-2 py-1.5 text-sm"
              aria-label={t('pipelines.status')}
              value={model.jobStatus}
              onChange={(event) => model.setJobStatus(event.target.value)}
            >
              <option value="">{t('pipelines.allStatuses')}</option>
              {model.jobStatuses.map((status) => (
                <option value={status}>{pipelineStatusLabel(status)}</option>
              ))}
            </select>
          )}
          <span role="status" class="text-fg-muted text-xs">
            {t('pipelines.jobResults', {
              visible: model.visibleJobs.length,
              total: model.tabJobs.length,
            })}
          </span>
        </div>
      )}
      {(model.tabJobs.length > 0 || model.tab === 'failed') &&
        model.visibleJobs.length === 0 && (
          <p class="text-fg-muted text-sm">{t('pipelines.noMatchingJobs')}</p>
        )}
      {!showList() && model.visibleJobs.length > 0 && (
        <For each={[model.runKey]}>
          {() => <PipelineStageGraph details={model} />}
        </For>
      )}
      {showList() && model.visibleJobs.length > 0 && (
        <ul class="pipeline-jobs-list">
          {model.visibleJobs.map((job) => (
            <PipelineJobItem model={model} job={job} showMetadata />
          ))}
        </ul>
      )}
      {!isRelated() && model.payload.moreJobs}
    </>
  );
};
