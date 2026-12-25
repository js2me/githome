import { createMemo } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ArrowRotateRight, CircleStop } from '@/shared/lib/solid/icons';
import { control, type RunProps } from './run-presentation';
export const RunAction = (
  props: RunProps & {
    compact?: boolean;
  },
) => {
  const model = props.model;
  const list = model.pipelineList;

  const cancel = createMemo(() => list.isPipelineCancelable(props.run));
  return (
    <>
      {(() => {
        if (!cancel() && !list.isPipelineRetryable(props.run)) return null;
        const label = cancel() ? t('common.cancel2') : t('common.retry');
        const Icon = cancel() ? CircleStop : ArrowRotateRight;
        const hint = t('pipelines.pipeline', {
          v1: label,
          v2: props.run.id,
        });
        const busy = list.busyPipelineId === props.run.id;
        return (
          <button
            type="button"
            class={props.compact ? 'pipeline-icon-action' : control}
            aria-label={hint}
            title={hint}
            disabled={list.jobRunner.hasPending || list.busyPipelineId !== null}
            aria-busy={busy}
            onClick={() =>
              void model.runPipeline(props.run, cancel() ? 'cancel' : 'retry')
            }
          >
            <Icon width={16} height={16} aria-hidden="true" />
            {!props.compact && (busy ? t('pipelines.working') : label)}
          </button>
        );
      })()}
    </>
  );
};
