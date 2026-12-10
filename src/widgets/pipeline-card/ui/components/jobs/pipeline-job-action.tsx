import {
  ArrowsRotateRight,
  Ban,
  ClockArrowRotateLeft,
  PlayFill,
} from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';

const actions = {
  play: { Icon: PlayFill, key: 'pipelines.run' },
  retry: { Icon: ArrowsRotateRight, key: 'common.retry' },
  cancel: { Icon: Ban, key: 'common.cancel2' },
  unschedule: { Icon: ClockArrowRotateLeft, key: 'pipelines.unschedule' },
} as const;

interface PipelineJobActionProps {
  action: keyof typeof actions;
  target: { job: string } | { stage: string } | { pipeline: number };
  busy: boolean;
  disabled?: boolean;
  onRun: () => void;
}

export const PipelineJobAction = observer(
  ({ action, target, busy, disabled, onRun }: PipelineJobActionProps) => {
    const { Icon, key } = actions[action];
    const label =
      'job' in target
        ? action === 'cancel'
          ? t('pipelines.cancelJob', { name: target.job })
          : t('pipelines.job', { v1: t(key), v2: target.job })
        : 'pipeline' in target
          ? t('pipelines.pipeline', { v1: t(key), v2: target.pipeline })
          : t('pipelines.runStage', { stage: target.stage });
    return (
      <button
        className="pipeline-graph-action"
        type="button"
        aria-label={label}
        title={label}
        aria-busy={busy}
        disabled={disabled}
        onClick={onRun}
      >
        {busy ? (
          <span
            className="size-3.5 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin"
            aria-hidden
          />
        ) : (
          <Icon
            className={
              action === 'play' ? 'size-3.5 translate-x-px' : 'size-3.5'
            }
            aria-hidden
          />
        )}
      </button>
    );
  },
);
