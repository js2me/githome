import { mergeProps } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ArrowRotateRight, CircleStop } from '@/shared/lib/solid/icons';
import { control, type RunProps } from './run-presentation';
export const RunAction = (
  _props: RunProps & {
    compact?: boolean;
  },
) => {
  const _values = mergeProps(
    {
      compact: false,
    },
    _props,
  );
  const model = _values.model;
  const list = derived(() => model.pipelineList);
  const cancel = derived(() => list.value.isPipelineCancelable(_values.run));
  return (
    <>
      {(() => {
        if (!cancel.value && !list.value.isPipelineRetryable(_values.run))
          return null;
        const label = cancel.value ? t('common.cancel2') : t('common.retry');
        const Icon = cancel.value ? CircleStop : ArrowRotateRight;
        const hint = t('pipelines.pipeline', {
          v1: label,
          v2: _values.run.id,
        });
        const busy = list.value.busyPipelineId === _values.run.id;
        return (
          <button
            type="button"
            class={_values.compact ? 'pipeline-icon-action' : control}
            aria-label={hint}
            title={hint}
            disabled={
              list.value.jobRunner.hasPending ||
              list.value.busyPipelineId !== null
            }
            aria-busy={busy}
            onClick={() =>
              void model.runPipeline(
                _values.run,
                cancel.value ? 'cancel' : 'retry',
              )
            }
          >
            <Icon width={16} height={16} aria-hidden="true" />
            {!_values.compact && (busy ? t('pipelines.working') : label)}
          </button>
        );
      })()}
    </>
  );
};
