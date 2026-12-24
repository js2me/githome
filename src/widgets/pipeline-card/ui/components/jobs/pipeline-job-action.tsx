import { Dynamic } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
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
export const PipelineJobAction = (_props: PipelineJobActionProps) => {
  const getIcon = () => actions[_props.action].Icon;
  const label = derived(() =>
    'job' in _props.target
      ? _props.action === 'cancel'
        ? t('pipelines.cancelJob', {
            name: _props.target.job,
          })
        : t('pipelines.job', {
            v1: t(actions[_props.action].key),
            v2: _props.target.job,
          })
      : 'pipeline' in _props.target
        ? t('pipelines.pipeline', {
            v1: t(actions[_props.action].key),
            v2: _props.target.pipeline,
          })
        : t('pipelines.runStage', {
            stage: _props.target.stage,
          }),
  );
  return (
    <button
      class="pipeline-graph-action"
      type="button"
      aria-label={label.value}
      title={label.value}
      aria-busy={_props.busy}
      disabled={_props.disabled}
      onClick={_props.onRun}
    >
      {_props.busy ? (
        <span
          class="size-3.5 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin"
          aria-hidden="true"
        />
      ) : (
        <Dynamic
          component={getIcon()}
          className={
            _props.action === 'play' ? 'size-3.5 translate-x-px' : 'size-3.5'
          }
          aria-hidden="true"
        />
      )}
    </button>
  );
};
