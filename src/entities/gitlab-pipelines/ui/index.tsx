import { type MessageKey, t } from '@/shared/lib/i18n';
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
} from '@/shared/lib/solid/icons';
import {
  pipelineStatusColors,
  pipelineStatusTone,
} from '../model/pipeline-status-tone';

interface StatusAppearance {
  labelKey: MessageKey;
  icon: typeof Clock;
  outlined?: typeof Clock;
}
const statuses: Record<string, StatusAppearance> = {
  success: {
    labelKey: 'pipelines.passed',
    icon: CircleCheckFill,
    outlined: Check,
  },
  failed: {
    labelKey: 'pipelines.failed',
    icon: CircleXmarkFill,
    outlined: Xmark,
  },
  running: {
    labelKey: 'pipelines.running',
    icon: CircleDashed,
  },
  canceled: {
    labelKey: 'pipelines.canceled',
    icon: CircleMinus,
    outlined: Minus,
  },
  canceling: {
    labelKey: 'pipelines.canceling',
    icon: CircleMinus,
  },
  skipped: {
    labelKey: 'pipelines.skipped',
    icon: CircleMinus,
    outlined: Minus,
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
    icon: Clock,
  },
  scheduled: {
    labelKey: 'pipelines.scheduled',
    icon: Clock,
  },
  preparing: {
    labelKey: 'pipelines.preparing',
    icon: Clock,
  },
  pending: {
    labelKey: 'pipelines.pending',
    icon: Clock,
  },
  waiting_for_resource: {
    labelKey: 'pipelines.waitingForResources',
    icon: Clock,
  },
  waiting_for_callback: {
    labelKey: 'pipelines.waitingForCallback',
    icon: Clock,
  },
};
export const pipelineStatusLabel = (status: string): string => {
  const key = statuses[status]?.labelKey;
  return key ? t(key) : status.replaceAll('_', ' ');
};
export const PipelineStatus = (props: {
  status: string;
  iconOnly?: boolean;
  compact?: boolean;
}) => {
  return (
    <>
      {(() => {
        const { status, iconOnly, compact } = props;
        const appearance = statuses[status];
        const Icon = appearance?.icon ?? CircleDashed;
        const label = pipelineStatusLabel(status);
        const color = pipelineStatusColors[pipelineStatusTone(status)];
        const border = compact ? 'border' : 'border-2';
        const spinner = (status === 'running' || status === 'canceling') && (
          <span
            class={`size-full rounded-full border-current border-r-transparent motion-safe:not-pointer-coarse:animate-spin ${border}`}
            aria-hidden="true"
          />
        );

        if (!iconOnly) {
          return (
            <span
              class="inline-flex min-w-0 items-center gap-1.5 font-semibold text-xs"
              style={{ color }}
            >
              {spinner ? (
                <span class="grid size-4 shrink-0">{spinner}</span>
              ) : (
                <Icon className="size-4 shrink-0" aria-hidden="true" />
              )}
              <span>{label}</span>
            </span>
          );
        }

        const StatusIcon = appearance?.outlined ?? Icon;
        return (
          <span
            role="img"
            aria-label={label}
            title={label}
            class={`grid shrink-0 place-items-center rounded-full bg-current/10 ${compact ? 'size-3.5' : 'size-6'} ${spinner ? '' : `${border} border-current`}`}
            style={{ color }}
          >
            {spinner ||
              (Icon === Clock ? (
                <svg
                  viewBox="0 0 16 16"
                  class="block size-full"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  aria-hidden="true"
                >
                  <path d="M8 8l3 2" />
                  <path
                    d="M8 8V3.5"
                    class="origin-center motion-safe:not-pointer-coarse:animate-[spin_12s_linear_infinite]"
                  />
                  <circle
                    cx="8"
                    cy="8"
                    r="1"
                    fill="currentColor"
                    stroke="none"
                  />
                </svg>
              ) : Icon === CirclePause ? (
                <svg
                  viewBox="0 0 12 12"
                  class={compact ? 'size-2' : 'size-3'}
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <rect x="1" width="4" height="12" rx="1.5" />
                  <rect x="7" width="4" height="12" rx="1.5" />
                </svg>
              ) : (
                <StatusIcon
                  className={compact ? 'size-2' : 'size-3.5'}
                  aria-hidden="true"
                />
              ))}
          </span>
        );
      })()}
    </>
  );
};
