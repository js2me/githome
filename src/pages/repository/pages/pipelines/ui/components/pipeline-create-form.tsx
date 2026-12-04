import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { PipelineList } from '../../model/pipeline-list';
import { control } from './run-presentation';

export const PipelineCreateForm = observer(
  ({ list }: { list: PipelineList }) => (
    <form
      className="grid gap-3 border-[var(--glass-border)] border-b p-4"
      aria-label={t('pipelines.runAPipeline')}
      onSubmit={(event) => {
        event.preventDefault();
        void list.createPipeline();
      }}
    >
      <label className="grid gap-1.5 font-semibold text-sm">
        {t('pipelines.branchTagOrCommitSha')}
        <input
          className="glass-input min-w-0 rounded-lg px-3 py-2 font-normal"
          autoComplete="off"
          required
          value={list.state.pipelineRef}
          onChange={(event) => list.setPipelineRef(event.target.value)}
        />
      </label>
      <label className="grid gap-1.5 font-semibold text-sm">
        {t('pipelines.variables')}
        <span className="font-normal text-fg-muted text-xs">
          {t('pipelines.oneKeyValuePairPerLine')}
        </span>
        <textarea
          className="glass-input min-h-20 min-w-0 rounded-lg px-3 py-2 font-mono font-normal"
          placeholder="ENV=staging"
          value={list.state.variablesText}
          onChange={(event) => list.setVariablesText(event.target.value)}
        />
      </label>
      {list.createPipelineError && (
        <p role="alert" className="text-[var(--color-danger-fg)] text-sm">
          {list.createPipelineError}
        </p>
      )}
      <div className="flex gap-2">
        <button
          className={control}
          type="submit"
          disabled={list.isCreatingPipeline}
        >
          {list.isCreatingPipeline
            ? t('pipelines.starting')
            : t('pipelines.run')}
        </button>
        <button
          className={control}
          type="button"
          disabled={list.isCreatingPipeline}
          onClick={list.toggleCreateForm}
        >
          {t('common.cancel')}
        </button>
      </div>
    </form>
  ),
);
