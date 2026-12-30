import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, For, Show } from 'solid-js';
import { pipelineStatusLabel } from '@/entities/gitlab-pipelines/ui';
import { PipelineSchedules } from '@/features/pipeline-schedules/ui';
import { t } from '@/shared/lib/i18n';
import { Funnel, Magnifier, Play, Xmark } from '@/shared/lib/solid/icons';
import type { PipelineList } from '../../model/pipeline-list';
import { PipelinesPageVM } from '../../model/vm';
import { PipelineRefInput } from './pipeline-ref-input';
import { pipelineSourceLabel, pipelineSources } from './run-presentation';

const filterStatuses = [
  'running',
  'pending',
  'success',
  'failed',
  'manual',
  'canceled',
  'skipped',
  'scheduled',
  'created',
  'preparing',
  'waiting_for_resource',
  'waiting_for_callback',
  'canceling',
];
export const PipelineFilters = (props: { list: PipelineList }) => {
  const model = useViewModel(PipelinesPageVM);
  const project = () => model.parentViewModel.project;
  const connection = () => model.globals.stores.settings.activeConnection;
  const [more, setMore] = createSignal(false);
  const compactLabel = () =>
    `${t('pipelines.status')} · ${t('pipelines.source')}`;
  return (
    <>
      <header class="pipeline-heading">
        <h2 id="pipelines-heading">{t('pipelines.pipelines')}</h2>
        <div>
          <Show
            when={
              project() &&
              connection() &&
              JSON.stringify([
                project()?.id,
                connection()?.id,
                connection()?.credentialsRevision,
              ])
            }
            keyed
          >
            <PipelineSchedules
              connection={connection()!}
              project={project()!}
              refresh={props.list.refresh}
            />
          </Show>
          {props.list.canManagePipelines && (
            <button
              class="gh-btn gh-btn-primary"
              type="button"
              aria-label={t('pipelines.runPipeline')}
              aria-expanded={props.list.state.isCreateFormOpen}
              onClick={props.list.toggleCreateForm}
            >
              <Play aria-hidden="true" />
              <span class="wrap-anywhere min-w-0">
                {t('pipelines.runPipeline')}
              </span>
              <span class="pipeline-short-name">{t('pipelines.run')}</span>
            </button>
          )}
        </div>
      </header>
      <div class="pipeline-toolbar" data-expanded={more()}>
        <label class="grid min-w-0 gap-1.5 font-semibold text-fg-muted text-xs">
          {t('pipelines.status')}
          <select
            class="gh-input"
            value={props.list.state.statusFilter}
            onChange={(event) => props.list.setStatusFilter(event.target.value)}
          >
            <option value="">{t('pipelines.allStatuses')}</option>
            <For each={filterStatuses}>
              {(status) => (
                <option value={status}>{pipelineStatusLabel(status)}</option>
              )}
            </For>
          </select>
        </label>
        <form
          class="flex min-w-0 items-end gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            props.list.applyRefFilter();
          }}
        >
          <PipelineRefInput list={props.list} />
          <button
            class="gh-btn gh-btn-icon"
            type="submit"
            aria-label={t('pipelines.applyBranchFilter')}
            title={t('pipelines.applyBranchFilter')}
          >
            <Magnifier width={16} height={16} aria-hidden="true" />
          </button>
          {props.list.state.refFilter && (
            <button
              class="gh-btn gh-btn-icon"
              type="button"
              aria-label={t('pipelines.resetBranchFilter')}
              title={t('pipelines.resetBranchFilter')}
              onClick={() => {
                props.list.setRefSearch('');
                props.list.applyRefFilter();
              }}
            >
              <Xmark width={15} height={15} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            class="gh-btn gh-btn-icon pipeline-more"
            aria-expanded={more()}
            aria-label={compactLabel()}
            title={compactLabel()}
            data-active={Boolean(
              props.list.state.sourceFilter || props.list.state.statusFilter,
            )}
            onClick={() => setMore(!more())}
          >
            <Funnel aria-hidden="true" />
          </button>
        </form>
        <label class="grid min-w-0 gap-1.5 font-semibold text-fg-muted text-xs">
          {t('pipelines.source')}
          <select
            class="gh-input"
            value={props.list.state.sourceFilter}
            onChange={(event) => props.list.setSourceFilter(event.target.value)}
          >
            <option value="">{t('pipelines.allSources')}</option>
            <For each={pipelineSources}>
              {(source) => (
                <option value={source}>{pipelineSourceLabel(source)}</option>
              )}
            </For>
          </select>
        </label>
        <div class="pipeline-refinements">
          <label class="inline-flex min-h-9 cursor-pointer items-center gap-2 text-[13px]">
            <input
              type="checkbox"
              class="size-4 accent-[var(--glass-accent)]"
              checked={props.list.state.latestByTag}
              onChange={(event) =>
                props.list.setLatestByTag(event.target.checked)
              }
            />
            {t('pipelines.latestByTag')}
          </label>
          <label class="inline-flex min-h-9 cursor-pointer items-center gap-2 text-[13px]">
            <input
              type="checkbox"
              class="size-4 accent-[var(--glass-accent)]"
              checked={props.list.state.onlyMine}
              onChange={(event) => props.list.setOnlyMine(event.target.checked)}
            />
            {t('pipelines.onlyMine')}
          </label>

          {(props.list.hasFilters || props.list.state.refSearch) && (
            <button
              type="button"
              class="gh-btn gh-btn-sm gh-btn-quiet"
              onClick={props.list.clearFilters}
            >
              <Xmark aria-hidden="true" />
              {t('pipelines.clearFilters')}
            </button>
          )}
        </div>
      </div>
    </>
  );
};
