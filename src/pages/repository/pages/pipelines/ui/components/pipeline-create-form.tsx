import { t } from '@/shared/lib/i18n';
import type { PipelineList } from '../../model/pipeline-list';
import { control } from './run-presentation';
export const PipelineCreateForm = (props: { list: PipelineList }) => {
  return (
    <form
      class="grid gap-3 border-[var(--glass-border)] border-b p-4"
      aria-label={t('pipelines.runAPipeline')}
      onSubmit={(event) => {
        event.preventDefault();
        void props.list.createPipeline();
      }}
    >
      <label class="grid gap-1.5 font-semibold text-sm">
        {t('pipelines.branchTagOrCommitSha')}
        <input
          class="glass-input min-w-0 rounded-lg px-3 py-2 font-normal"
          autocomplete="off"
          required
          value={props.list.state.pipelineRef}
          onInput={(event) => props.list.setPipelineRef(event.target.value)}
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
          value={props.list.state.variablesText}
          onInput={(event) => props.list.setVariablesText(event.target.value)}
        />
      </label>
      {props.list.createPipelineError && (
        <p role="alert" class="text-[var(--color-danger-fg)] text-sm">
          {props.list.createPipelineError}
        </p>
      )}
      <div class="flex gap-2">
        <button
          class={control}
          type="submit"
          disabled={props.list.isCreatingPipeline}
        >
          {props.list.isCreatingPipeline
            ? t('pipelines.starting')
            : t('pipelines.run')}
        </button>
        <button
          class={control}
          type="button"
          disabled={props.list.isCreatingPipeline}
          onClick={props.list.toggleCreateForm}
        >
          {t('common.cancel')}
        </button>
      </div>
    </form>
  );
};
