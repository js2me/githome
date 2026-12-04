import { Magnifier, Play, Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { pipelineStatusLabel } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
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

export const PipelineFilters = observer(({ list }: { list: PipelineList }) => (
  <div className="pipeline-toolbar">
    <label className="grid min-w-0 gap-1.5 font-semibold text-fg-muted text-xs">
      {t('pipelines.status')}
      <select
        className="glass-input h-9 min-w-0 rounded-lg px-2 font-normal text-fg-default text-sm"
        value={list.state.statusFilter}
        onChange={(event) => list.setStatusFilter(event.target.value)}
      >
        <option value="">{t('pipelines.allStatuses')}</option>
        {filterStatuses.map((status) => (
          <option key={status} value={status}>
            {pipelineStatusLabel(status)}
          </option>
        ))}
      </select>
    </label>
    <form
      className="flex min-w-0 items-end gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        list.applyRefFilter();
      }}
    >
      <PipelineRefInput list={list} />
      <button
        className="glass-control grid size-9 shrink-0 place-items-center rounded-lg"
        type="submit"
        aria-label={t('pipelines.applyBranchFilter')}
        title={t('pipelines.applyBranchFilter')}
      >
        <Magnifier width={16} height={16} aria-hidden />
      </button>
      {list.state.refFilter && (
        <button
          className="glass-control grid size-9 shrink-0 place-items-center rounded-lg"
          type="button"
          aria-label={t('pipelines.resetBranchFilter')}
          title={t('pipelines.resetBranchFilter')}
          onClick={() => {
            list.setRefSearch('');
            list.applyRefFilter();
          }}
        >
          <Xmark width={15} height={15} aria-hidden />
        </button>
      )}
    </form>
    <label className="grid min-w-0 gap-1.5 font-semibold text-fg-muted text-xs">
      {t('pipelines.source')}
      <select
        className="glass-input h-9 min-w-0 rounded-lg px-2 font-normal text-fg-default text-sm"
        value={list.state.sourceFilter}
        onChange={(event) => list.setSourceFilter(event.target.value)}
      >
        <option value="">{t('pipelines.allSources')}</option>
        {pipelineSources.map((source) => (
          <option key={source} value={source}>
            {pipelineSourceLabel(source)}
          </option>
        ))}
      </select>
    </label>
    <div className="flex flex-wrap items-center gap-2">
      <label className="glass-control inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-3 font-semibold text-sm">
        <input
          type="checkbox"
          className="size-4 accent-[var(--glass-accent)]"
          checked={list.state.latestByTag}
          onChange={(event) => list.setLatestByTag(event.target.checked)}
        />
        {t('pipelines.latestByTag')}
      </label>
      <label className="glass-control inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-3 font-semibold text-sm">
        <input
          type="checkbox"
          className="size-4 accent-[var(--glass-accent)]"
          checked={list.state.onlyMine}
          onChange={(event) => list.setOnlyMine(event.target.checked)}
        />
        {t('pipelines.onlyMine')}
      </label>
      <div className="flex min-w-0 max-w-full gap-2">
        <button
          type="button"
          className={`${control} min-w-0 disabled:opacity-50`}
          disabled={!list.hasFilters && !list.state.refSearch}
          onClick={list.clearFilters}
        >
          <span className="wrap-anywhere min-w-0">
            {t('pipelines.clearFilters')}
          </span>
        </button>
        {list.canManagePipelines && (
          <button
            className="glass-primary inline-flex min-h-9 min-w-0 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
            type="button"
            aria-expanded={list.state.isCreateFormOpen}
            onClick={list.toggleCreateForm}
          >
            <Play className="size-3.5 shrink-0" aria-hidden />
            <span className="wrap-anywhere min-w-0">
              {t('pipelines.runPipeline')}
            </span>
          </button>
        )}
      </div>
    </div>
  </div>
));
