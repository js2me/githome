import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { pipelineStatusLabel } from '@/entities/gitlab-pipelines/ui';
import { PipelineSchedules } from '@/features/pipeline-schedules/ui';
import { t } from '@/shared/lib/i18n';
import { Magnifier, Play, Xmark } from '@/shared/lib/solid/icons';
import type { PipelineList } from '../../model/pipeline-list';
import { PipelinesPageVM } from '../../model/vm';
import { PipelineRefInput } from './pipeline-ref-input';
import {
  control,
  pipelineSourceLabel,
  pipelineSources,
} from './run-presentation';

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
  return (
    <div class="pipeline-toolbar">
      <label class="grid min-w-0 gap-1.5 font-semibold text-fg-muted text-xs">
        {t('pipelines.status')}
        <select
          class="glass-input h-9 min-w-0 rounded-lg px-2 font-normal text-fg-default text-sm"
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
          class="glass-control grid size-9 shrink-0 place-items-center rounded-lg"
          type="submit"
          aria-label={t('pipelines.applyBranchFilter')}
          title={t('pipelines.applyBranchFilter')}
        >
          <Magnifier width={16} height={16} aria-hidden="true" />
        </button>
        {props.list.state.refFilter && (
          <button
            class="glass-control grid size-9 shrink-0 place-items-center rounded-lg"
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
      </form>
      <label class="grid min-w-0 gap-1.5 font-semibold text-fg-muted text-xs">
        {t('pipelines.source')}
        <select
          class="glass-input h-9 min-w-0 rounded-lg px-2 font-normal text-fg-default text-sm"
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
      <div class="flex flex-wrap items-center gap-2">
        <label class="glass-control inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-3 font-semibold text-sm">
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
        <label class="glass-control inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-3 font-semibold text-sm">
          <input
            type="checkbox"
            class="size-4 accent-[var(--glass-accent)]"
            checked={props.list.state.onlyMine}
            onChange={(event) => props.list.setOnlyMine(event.target.checked)}
          />
          {t('pipelines.onlyMine')}
        </label>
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
            projectId={project()!.id}
            defaultBranch={project()!.default_branch ?? ''}
            refresh={props.list.refresh}
          />
        </Show>
        <div class="flex min-w-0 max-w-full gap-2">
          <button
            type="button"
            class={`${control} min-w-0 disabled:opacity-50`}
            disabled={!props.list.hasFilters && !props.list.state.refSearch}
            onClick={props.list.clearFilters}
          >
            <span class="wrap-anywhere min-w-0">
              {t('pipelines.clearFilters')}
            </span>
          </button>
          {props.list.canManagePipelines && (
            <button
              class="glass-primary inline-flex min-h-9 min-w-0 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
              type="button"
              aria-expanded={props.list.state.isCreateFormOpen}
              onClick={props.list.toggleCreateForm}
            >
              <Play className="size-3.5 shrink-0" aria-hidden="true" />
              <span class="wrap-anywhere min-w-0">
                {t('pipelines.runPipeline')}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
