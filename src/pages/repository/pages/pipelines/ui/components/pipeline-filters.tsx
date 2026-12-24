import { pipelineStatusLabel } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import { Magnifier, Play, Xmark } from '@/shared/lib/solid/icons';
import type { PipelineList } from '../../model/pipeline-list';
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
export const PipelineFilters = (_props: { list: PipelineList }) => {
  return (
    <div class="pipeline-toolbar">
      <label class="grid min-w-0 gap-1.5 font-semibold text-fg-muted text-xs">
        {t('pipelines.status')}
        <select
          class="glass-input h-9 min-w-0 rounded-lg px-2 font-normal text-fg-default text-sm"
          value={_props.list.state.statusFilter}
          onChange={(event) => _props.list.setStatusFilter(event.target.value)}
        >
          <option value="">{t('pipelines.allStatuses')}</option>
          {filterStatuses.map((status) => (
            <option value={status}>{pipelineStatusLabel(status)}</option>
          ))}
        </select>
      </label>
      <form
        class="flex min-w-0 items-end gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          _props.list.applyRefFilter();
        }}
      >
        <PipelineRefInput list={_props.list} />
        <button
          class="glass-control grid size-9 shrink-0 place-items-center rounded-lg"
          type="submit"
          aria-label={t('pipelines.applyBranchFilter')}
          title={t('pipelines.applyBranchFilter')}
        >
          <Magnifier width={16} height={16} aria-hidden="true" />
        </button>
        {_props.list.state.refFilter && (
          <button
            class="glass-control grid size-9 shrink-0 place-items-center rounded-lg"
            type="button"
            aria-label={t('pipelines.resetBranchFilter')}
            title={t('pipelines.resetBranchFilter')}
            onClick={() => {
              _props.list.setRefSearch('');
              _props.list.applyRefFilter();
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
          value={_props.list.state.sourceFilter}
          onChange={(event) => _props.list.setSourceFilter(event.target.value)}
        >
          <option value="">{t('pipelines.allSources')}</option>
          {pipelineSources.map((source) => (
            <option value={source}>{pipelineSourceLabel(source)}</option>
          ))}
        </select>
      </label>
      <div class="flex flex-wrap items-center gap-2">
        <label class="glass-control inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-3 font-semibold text-sm">
          <input
            type="checkbox"
            class="size-4 accent-[var(--glass-accent)]"
            checked={_props.list.state.latestByTag}
            onChange={(event) =>
              _props.list.setLatestByTag(event.target.checked)
            }
          />
          {t('pipelines.latestByTag')}
        </label>
        <label class="glass-control inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-3 font-semibold text-sm">
          <input
            type="checkbox"
            class="size-4 accent-[var(--glass-accent)]"
            checked={_props.list.state.onlyMine}
            onChange={(event) => _props.list.setOnlyMine(event.target.checked)}
          />
          {t('pipelines.onlyMine')}
        </label>
        <div class="flex min-w-0 max-w-full gap-2">
          <button
            type="button"
            class={`${control} min-w-0 disabled:opacity-50`}
            disabled={!_props.list.hasFilters && !_props.list.state.refSearch}
            onClick={_props.list.clearFilters}
          >
            <span class="wrap-anywhere min-w-0">
              {t('pipelines.clearFilters')}
            </span>
          </button>
          {_props.list.canManagePipelines && (
            <button
              class="glass-primary inline-flex min-h-9 min-w-0 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
              type="button"
              aria-expanded={_props.list.state.isCreateFormOpen}
              onClick={_props.list.toggleCreateForm}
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
