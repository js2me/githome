import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, For, Show } from 'solid-js';
import { pipelineStatusLabel } from '@/entities/gitlab-pipelines/ui';
import { t } from '@/shared/lib/i18n';
import { PipelineDetailsDialogVM } from '../../../model/details-dialog';
import { PipelineJobItem } from '../graph/pipeline-job-item';
import { PipelineRelations } from '../graph/pipeline-relations';
import { PipelineStageGraph } from '../pipeline-stage-graph';
export const PipelineJobsPanel = () => {
  const model = useViewModel(PipelineDetailsDialogVM);

  const showList = () => model.tab === 'jobs' || model.tab === 'failed';

  const error = createMemo(() =>
    [
      model.related.target ? model.related.error : model.payload.error,
      model.tab === 'jobs' ? model.jobHistory.error?.message : undefined,
      model.scheduledPlayError,
    ]
      .filter(Boolean)
      .join('\n'),
  );
  const loading = () =>
    ((model.related.target ? model.related.loading : model.payload.loading) &&
      !model.jobs.length) ||
    (model.tab === 'jobs' && model.jobHistory.isLoading);
  return (
    <>
      {loading() && (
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
        <Show when={model.runKey} keyed>
          <PipelineRelations />
        </Show>
      )}
      {!loading() &&
        !error() &&
        !model.hasPipelineGraph &&
        !model.tabJobs.length && (
          <p class="text-fg-muted text-sm">
            {t('pipelines.thisPipelineHasNoJobs')}
          </p>
        )}
      {(model.payload.manager || model.payload.projectId != null) &&
        model.tabJobs.length > 0 && (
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
                <For each={model.jobStatuses}>
                  {(status) => (
                    <option value={status}>
                      {pipelineStatusLabel(status)}
                    </option>
                  )}
                </For>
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
        <Show when={model.runKey} keyed>
          <PipelineStageGraph />
        </Show>
      )}
      {showList() && model.visibleJobs.length > 0 && (
        <ul class="pipeline-jobs-list">
          {model.visibleJobs.map((job) => (
            <PipelineJobItem job={job} showMetadata />
          ))}
        </ul>
      )}
      {!model.related.target && model.payload.moreJobs}
    </>
  );
};
