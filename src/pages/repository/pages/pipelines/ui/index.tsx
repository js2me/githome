import { withViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { PipelinesPageVM } from '../model/vm';
import './styles.css';
import { PipelineCreateForm } from './components/pipeline-create-form';
import { PipelineFilters } from './components/pipeline-filters';
import { RunDetails } from './components/run-details';
import { control } from './components/run-presentation';
import { RunRow } from './components/run-row';

export const PipelinesPage = withViewModel(PipelinesPageVM, ({ model }) => {
  const list = model.pipelineList;
  const { selectedPipeline, linkedPipelineQuery } = model;
  return (
    <section
      ref={model.keyboard.root}
      className="w-full min-w-0"
      aria-labelledby="pipelines-heading"
    >
      <h2 id="pipelines-heading" className="sr-only">
        {t('pipelines.pipelines')}
      </h2>
      <div className="glass-panel pipeline-list overflow-hidden rounded-lg">
        <PipelineFilters list={list} />
        {list.state.isCreateFormOpen && <PipelineCreateForm list={list} />}
        {list.isLoading && (
          <p className="p-8 text-center text-fg-muted text-sm" role="status">
            {t('pipelines.loadingPipelines')}
          </p>
        )}
        {list.showLoadError && (
          <StatusMessage className="m-3" error>
            {list.errorMessage}
          </StatusMessage>
        )}
        {list.showEmptyListMessage && (
          <p className="p-8 text-center text-fg-muted text-sm" role="status">
            {list.hasFilters
              ? t('pipelines.noPipelinesMatchTheseFilters')
              : t('pipelines.thisProjectHasNoPipelinesYet')}
          </p>
        )}
        {list.pipelines.length > 0 && (
          <>
            <div className="pipeline-columns" aria-hidden>
              <span>{t('pipelines.run2')}</span>
              <span>{t('pipelines.author')}</span>
              <span>{t('pipelines.jobs')}</span>
              <span>{t('common.updated')}</span>
            </div>
            <ul
              className="m-0 list-none divide-y divide-[var(--glass-border)] p-0"
              aria-label={t('pipelines.pipelineRuns')}
            >
              {list.pipelines.map((run) => (
                <RunRow key={run.id} model={model} run={run} />
              ))}
            </ul>
          </>
        )}
        {(list.hasNextPage || list.isFetchingNextPage) && (
          <div className="border-[var(--glass-border)] border-t p-3 text-center">
            <button
              className={control}
              type="button"
              disabled={!list.canLoadMore}
              onClick={list.loadMore}
            >
              {list.isFetchingNextPage
                ? t('common.loading')
                : list.canLoadMoreLabel}
            </button>
          </div>
        )}
      </div>
      {!list.canManagePipelines && (
        <p className="mt-3 text-fg-muted text-xs">
          {t('pipelines.managingPipelinesRequiresTheDeveloperRoleOr')}
        </p>
      )}
      {list.actionError && !selectedPipeline && (
        <StatusMessage error>{list.actionError}</StatusMessage>
      )}
      {linkedPipelineQuery.isLoading && !selectedPipeline && (
        <StatusMessage>{t('common.loading')}</StatusMessage>
      )}
      {linkedPipelineQuery.error && !selectedPipeline && (
        <StatusMessage error>
          {t('pipelines.couldNotLoadThePipeline')}
        </StatusMessage>
      )}
      {selectedPipeline && (
        <RunDetails
          key={`${model.globals.stores.settings.activeId}/${selectedPipeline.project_id}/${selectedPipeline.id}`}
          model={model}
          run={selectedPipeline}
        />
      )}
    </section>
  );
});
