import {
  Check,
  CircleCheckFill,
  CircleDashed,
  CircleMinus,
  CirclePause,
  CircleXmarkFill,
  Clock,
  Minus,
  Xmark,
} from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { type MessageKey, t } from '@/shared/lib/i18n';
import {
  pipelineStatusColors,
  pipelineStatusTone,
} from '../model/pipeline-status-tone';

interface StatusAppearance {
  labelKey: MessageKey;
  icon: typeof Clock;
}

const waiting = { icon: Clock };
const statuses: Record<string, StatusAppearance> = {
  success: {
    labelKey: 'pipelines.passed',
    icon: CircleCheckFill,
  },
  failed: {
    labelKey: 'pipelines.failed',
    icon: CircleXmarkFill,
  },
  running: {
    labelKey: 'pipelines.running',
    icon: CircleDashed,
  },
  canceled: {
    labelKey: 'pipelines.canceled',
    icon: CircleMinus,
  },
  canceling: {
    labelKey: 'pipelines.canceling',
    icon: CircleMinus,
  },
  skipped: {
    labelKey: 'pipelines.skipped',
    icon: CircleMinus,
  },
  manual: {
    labelKey: 'pipelines.manual',
    icon: CirclePause,
  },
  blocked: {
    labelKey: 'pipelines.blocked',
    icon: CirclePause,
  },
  created: {
    labelKey: 'pipelines.created',
    ...waiting,
  },
  scheduled: {
    labelKey: 'pipelines.scheduled',
    ...waiting,
  },
  preparing: {
    labelKey: 'pipelines.preparing',
    ...waiting,
  },
  pending: {
    labelKey: 'pipelines.pending',
    ...waiting,
  },
  waiting_for_resource: {
    labelKey: 'pipelines.waitingForResources',
    ...waiting,
  },
  waiting_for_callback: {
    labelKey: 'pipelines.waitingForCallback',
    ...waiting,
  },
};

const outlinedStatusIcons: Record<string, typeof Clock> = {
  success: Check,
  failed: Xmark,
  canceled: Minus,
  skipped: Minus,
};

export const pipelineStatusLabel = (status: string): string => {
  const key = statuses[status]?.labelKey;
  return key ? t(key) : status.replaceAll('_', ' ');
};

export const PipelineStatus = observer(
  ({
    status,
    iconOnly = false,
    compact = false,
  }: {
    status: string;
    iconOnly?: boolean;
    compact?: boolean;
  }) => {
    const appearance = statuses[status];
    const Icon = appearance?.icon ?? CircleDashed;
    const color = pipelineStatusColors[pipelineStatusTone(status)];
    const label = pipelineStatusLabel(status);

    const spinning = status === 'running' || status === 'canceling';
    const borderWidth = compact ? 'border' : 'border-2';
    const spinner = (
      <span
        className={`size-full rounded-full border-current border-r-transparent motion-safe:not-pointer-coarse:animate-spin ${borderWidth}`}
        aria-hidden
      />
    );

    if (iconOnly) {
      const StatusIcon = outlinedStatusIcons[status] ?? Icon;
      const paused = status === 'manual' || status === 'blocked';
      return (
        <span
          role="img"
          aria-label={label}
          title={label}
          className={`grid shrink-0 place-items-center rounded-full bg-current/10 ${compact ? 'size-3.5' : 'size-6'} ${spinning ? '' : `${borderWidth} border-current`}`}
          style={{ color }}
        >
          {spinning ? (
            spinner
          ) : StatusIcon === Clock ? (
            <svg
              viewBox="0 0 16 16"
              className="block size-full"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M8 8l3 2" />
              <path
                d="M8 8V3.5"
                className="origin-center motion-safe:not-pointer-coarse:animate-[spin_12s_linear_infinite]"
              />
              <circle cx="8" cy="8" r="1" fill="currentColor" stroke="none" />
            </svg>
          ) : paused ? (
            <svg
              viewBox="0 0 12 12"
              className={compact ? 'size-2' : 'size-3'}
              fill="currentColor"
              aria-hidden
            >
              <rect x="1" width="4" height="12" rx="1.5" />
              <rect x="7" width="4" height="12" rx="1.5" />
            </svg>
          ) : (
            <StatusIcon
              className={compact ? 'size-2' : 'size-3.5'}
              aria-hidden
            />
          )}
        </span>
      );
    }

    return (
      <span
        className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-xs"
        style={{ color }}
      >
        {spinning ? (
          <span className="grid size-4 shrink-0">{spinner}</span>
        ) : (
          <Icon className="size-4 shrink-0" aria-hidden />
        )}
        <span>{label}</span>
      </span>
    );
  },
);
