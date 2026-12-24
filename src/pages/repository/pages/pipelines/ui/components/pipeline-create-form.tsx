import { t } from '@/shared/lib/i18n';
import type { PipelineList } from '../../model/pipeline-list';
import { control } from './run-presentation';
export const PipelineCreateForm = (_props: { list: PipelineList }) => {
  return (
    <form
      class="grid gap-3 border-[var(--glass-border)] border-b p-4"
      aria-label={t('pipelines.runAPipeline')}
      onSubmit={(event) => {
        event.preventDefault();
        void _props.list.createPipeline();
      }}
    >
      <label class="grid gap-1.5 font-semibold text-sm">
        {t('pipelines.branchTagOrCommitSha')}
        <input
          class="glass-input min-w-0 rounded-lg px-3 py-2 font-normal"
          autocomplete="off"
          required
          value={_props.list.state.pipelineRef}
          onInput={(event) => _props.list.setPipelineRef(event.target.value)}
        />
      </label>
      <label class="grid gap-1.5 font-semibold text-sm">
        {t('pipelines.variables')}
        <span class="font-normal text-fg-muted text-xs">
          {t('pipelines.oneKeyValuePairPerLine')}
        </span>
        <textarea
          class="glass-input min-h-20 min-w-0 rounded-lg px-3 py-2 font-mono font-normal"
          placeholder="ENV=staging"
          value={_props.list.state.variablesText}
          onInput={(event) => _props.list.setVariablesText(event.target.value)}
        />
      </label>
      {_props.list.createPipelineError && (
        <p role="alert" class="text-[var(--color-danger-fg)] text-sm">
          {_props.list.createPipelineError}
        </p>
      )}
      <div class="flex gap-2">
        <button
          class={control}
          type="submit"
          disabled={_props.list.isCreatingPipeline}
        >
          {_props.list.isCreatingPipeline
            ? t('pipelines.starting')
            : t('pipelines.run')}
        </button>
        <button
          class={control}
          type="button"
          disabled={_props.list.isCreatingPipeline}
          onClick={_props.list.toggleCreateForm}
        >
          {t('common.cancel')}
        </button>
      </div>
    </form>
  );
};
