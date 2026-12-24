import { createMemo } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import {
  ArrowsRotateRight,
  Ban,
  ClockArrowRotateLeft,
  PlayFill,
} from '@/shared/lib/solid/icons';

const actions = {
  play: {
    Icon: PlayFill,
    key: 'pipelines.run',
  },
  retry: {
    Icon: ArrowsRotateRight,
    key: 'common.retry',
  },
  cancel: {
    Icon: Ban,
    key: 'common.cancel2',
  },
  unschedule: {
    Icon: ClockArrowRotateLeft,
    key: 'pipelines.unschedule',
  },
} as const;
interface PipelineJobActionProps {
  action: keyof typeof actions;
  target:
    | {
        job: string;
      }
    | {
        stage: string;
      }
    | {
        pipeline: number;
      };
  busy: boolean;
  disabled?: boolean;
  onRun: () => void;
}
export const PipelineJobAction = (props: PipelineJobActionProps) => {
  const getIcon = () => actions[props.action].Icon;
  const label = createMemo(() =>
    'job' in props.target
      ? props.action === 'cancel'
        ? t('pipelines.cancelJob', {
            name: props.target.job,
          })
        : t('pipelines.job', {
            v1: t(actions[props.action].key),
            v2: props.target.job,
          })
      : 'pipeline' in props.target
        ? t('pipelines.pipeline', {
            v1: t(actions[props.action].key),
            v2: props.target.pipeline,
          })
        : t('pipelines.runStage', {
            stage: props.target.stage,
          }),
  );
  return (
    <button
      class="pipeline-graph-action"
      type="button"
      aria-label={label()}
      title={label()}
      aria-busy={props.busy}
      disabled={props.disabled}
      onClick={props.onRun}
    >
      {props.busy ? (
        <span
          class="size-3.5 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin"
          aria-hidden="true"
        />
      ) : (
        <Dynamic
          component={getIcon()}
          className={
            props.action === 'play' ? 'size-3.5 translate-x-px' : 'size-3.5'
          }
          aria-hidden="true"
        />
      )}
    </button>
  );
};
