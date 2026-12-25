import { useViewModel } from 'mobx-view-model-solid';
import { Dynamic } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { ArrowRotateRight, CircleStop } from '@/shared/lib/solid/icons';
import { PipelinesPageVM } from '../../model/vm';
import { control, type RunProps } from './run-presentation';
export const RunAction = (
  props: RunProps & {
    compact?: boolean;
  },
) => {
  const model = useViewModel(PipelinesPageVM);

  const list = model.pipelineList;

  const cancel = () => list.isPipelineCancelable(props.run);
  const label = () => t(cancel() ? 'common.cancel2' : 'common.retry');
  const hint = () => t('pipelines.pipeline', { v1: label(), v2: props.run.id });
  const busy = () => list.busyPipelineId === props.run.id;
  return (
    <>
      {(cancel() || list.isPipelineRetryable(props.run)) && (
        <button
          type="button"
          class={props.compact ? 'pipeline-icon-action' : control}
          aria-label={hint()}
          title={hint()}
          disabled={list.jobRunner.hasPending || list.busyPipelineId !== null}
          aria-busy={busy()}
          onClick={() =>
            void model.runPipeline(props.run, cancel() ? 'cancel' : 'retry')
          }
        >
          <Dynamic
            component={cancel() ? CircleStop : ArrowRotateRight}
            width={16}
            height={16}
            aria-hidden="true"
          />
          {!props.compact && (busy() ? t('pipelines.working') : label())}
        </button>
      )}
    </>
  );
};
