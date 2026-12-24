import { For } from 'solid-js';
import { pipelineStatusLabel } from '@/entities/gitlab-pipelines/ui';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import type { PipelineDetailsDialogVM } from '../../../model/details-dialog';
import { PipelineJobItem } from '../graph/pipeline-job-item';
import { PipelineRelations } from '../graph/pipeline-relations';
import { PipelineStageGraph } from '../pipeline-stage-graph';
export const PipelineJobsPanel = ({
  model,
}: {
  model: PipelineDetailsDialogVM;
}) => {
  const isRelated = derived(() => Boolean(model.related.target));
  const gitlab = derived(() => model.payload.projectId != null);
  const showList = derived(
    () => model.tab === 'jobs' || model.tab === 'failed',
  );
  const filteredTotal = derived(() => model.tabJobs.length);
  const historyError = derived(() =>
    model.tab === 'jobs' ? model.jobHistory.error?.message : undefined,
  );
  const error = derived(() =>
    [
      isRelated.value ? model.related.error : model.payload.error,
      historyError.value,
      model.scheduledPlayError,
    ]
      .filter(Boolean)
      .join('\n'),
  );
  const loading = derived(
    () =>
      (isRelated.value ? model.related.loading : model.payload.loading) &&
      !model.jobs.length,
  );
  const jobHistoryLoading = derived(
    () => model.tab === 'jobs' && model.jobHistory.isLoading,
  );
  return (
    <>
      {(loading.value || jobHistoryLoading.value) && (
        <p role="status" class="text-fg-muted text-sm">
          {t('pipelines.loadingJobs')}
        </p>
      )}
      {error.value && (
        <p
          role="alert"
          class="whitespace-pre-line text-[var(--color-danger-fg)] text-sm"
        >
          {error.value}
        </p>
      )}
      {!showList.value && (
        <For each={[`relations/${model.runKey}`]}>
          {() => <PipelineRelations model={model} />}
        </For>
      )}
      {!loading.value &&
        !jobHistoryLoading.value &&
        !error.value &&
        !model.hasPipelineGraph &&
        !filteredTotal.value && (
          <p class="text-fg-muted text-sm">
            {t('pipelines.thisPipelineHasNoJobs')}
          </p>
        )}
      {(model.payload.manager || gitlab.value) && filteredTotal.value > 0 && (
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
              total: filteredTotal.value,
            })}
          </span>
        </div>
      )}
      {(filteredTotal.value > 0 || model.tab === 'failed') &&
        model.visibleJobs.length === 0 && (
          <p class="text-fg-muted text-sm">{t('pipelines.noMatchingJobs')}</p>
        )}
      {!showList.value && model.visibleJobs.length > 0 && (
        <For each={[model.runKey]}>
          {() => <PipelineStageGraph details={model} />}
        </For>
      )}
      {showList.value && model.visibleJobs.length > 0 && (
        <ul class="pipeline-jobs-list">
          {model.visibleJobs.map((job) => (
            <PipelineJobItem model={model} job={job} showMetadata />
          ))}
        </ul>
      )}
      {!isRelated.value && model.payload.moreJobs}
    </>
  );
};
