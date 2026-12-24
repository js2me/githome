import { withViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement, derived } from '@/shared/lib/solid/dom';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { PipelinesPageVM } from '../model/vm';
import './styles.css';
import { PipelineCreateForm } from './components/pipeline-create-form';
import { PipelineFilters } from './components/pipeline-filters';
import { RunDetails } from './components/run-details';
import { control } from './components/run-presentation';
import { RunRow } from './components/run-row';
export const PipelinesPage = withViewModel(PipelinesPageVM, ({ model }) => {
  const list = derived(() => model.pipelineList);
  return (
    <section
      ref={(element) => bindElement(element, () => model.keyboard.root)}
      class="w-full min-w-0"
      aria-labelledby="pipelines-heading"
    >
      <h2 id="pipelines-heading" class="sr-only">
        {t('pipelines.pipelines')}
      </h2>
      <div class="glass-panel pipeline-list overflow-hidden rounded-lg">
        <PipelineFilters list={list.value} />
        {list.value.state.isCreateFormOpen && (
          <PipelineCreateForm list={list.value} />
        )}
        {list.value.isLoading && (
          <p class="p-8 text-center text-fg-muted text-sm" role="status">
            {t('pipelines.loadingPipelines')}
          </p>
        )}
        {list.value.showLoadError && (
          <StatusMessage className="m-3" error>
            {list.value.errorMessage}
          </StatusMessage>
        )}
        {list.value.showEmptyListMessage && (
          <p class="p-8 text-center text-fg-muted text-sm" role="status">
            {list.value.hasFilters
              ? t('pipelines.noPipelinesMatchTheseFilters')
              : t('pipelines.thisProjectHasNoPipelinesYet')}
          </p>
        )}
        {list.value.pipelines.length > 0 && (
          <>
            <div class="pipeline-columns" aria-hidden="true">
              <span>{t('pipelines.run2')}</span>
              <span>{t('pipelines.author')}</span>
              <span>{t('pipelines.jobs')}</span>
              <span>{t('common.updated')}</span>
            </div>
            <ul
              class="m-0 list-none divide-y divide-[var(--glass-border)] p-0"
              aria-label={t('pipelines.pipelineRuns')}
            >
              {list.value.pipelines.map((run) => (
                <RunRow model={model} run={run} />
              ))}
            </ul>
          </>
        )}
        {(list.value.hasNextPage || list.value.isFetchingNextPage) && (
          <div class="border-[var(--glass-border)] border-t p-3 text-center">
            <button
              class={control}
              type="button"
              disabled={!list.value.canLoadMore}
              onClick={list.value.loadMore}
            >
              {list.value.isFetchingNextPage
                ? t('common.loading')
                : list.value.canLoadMoreLabel}
            </button>
          </div>
        )}
      </div>
      {!list.value.canManagePipelines && (
        <p class="mt-3 text-fg-muted text-xs">
          {t('pipelines.managingPipelinesRequiresTheDeveloperRoleOr')}
        </p>
      )}
      {list.value.actionError && !model.selectedPipeline && (
        <StatusMessage error>{list.value.actionError}</StatusMessage>
      )}
      {model.linkedPipelineQuery.isLoading && !model.selectedPipeline && (
        <StatusMessage>{t('common.loading')}</StatusMessage>
      )}
      {model.linkedPipelineQuery.error && !model.selectedPipeline && (
        <StatusMessage error>
          {t('pipelines.couldNotLoadThePipeline')}
        </StatusMessage>
      )}
      {model.selectedPipeline && (
        <For
          each={[
            `${model.globals.stores.settings.activeId}/${model.selectedPipeline.project_id}/${model.selectedPipeline.id}`,
          ]}
        >
          {() => <RunDetails model={model} run={model.selectedPipeline!} />}
        </For>
      )}
    </section>
  );
});
