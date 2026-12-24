import { withViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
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
        <PipelineFilters list={list} />
        {list.state.isCreateFormOpen && <PipelineCreateForm list={list} />}
        {list.isLoading && (
          <p class="p-8 text-center text-fg-muted text-sm" role="status">
            {t('pipelines.loadingPipelines')}
          </p>
        )}
        {list.showLoadError && (
          <StatusMessage className="m-3" error>
            {list.errorMessage}
          </StatusMessage>
        )}
        {list.showEmptyListMessage && (
          <p class="p-8 text-center text-fg-muted text-sm" role="status">
            {list.hasFilters
              ? t('pipelines.noPipelinesMatchTheseFilters')
              : t('pipelines.thisProjectHasNoPipelinesYet')}
          </p>
        )}
        <Show when={list.pipelines.length > 0}>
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
            <For each={list.pipelines}>
              {(run) => <RunRow model={model} run={run} />}
            </For>
          </ul>
        </Show>
        {(list.hasNextPage || list.isFetchingNextPage) && (
          <div class="border-[var(--glass-border)] border-t p-3 text-center">
            <button
              class={control}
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
        <p class="mt-3 text-fg-muted text-xs">
          {t('pipelines.managingPipelinesRequiresTheDeveloperRoleOr')}
        </p>
      )}
      {list.actionError && !model.selectedPipeline && (
        <StatusMessage error>{list.actionError}</StatusMessage>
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
