import { mergeProps } from 'solid-js';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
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
}
const waiting = {
  icon: Clock,
};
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
export const PipelineStatus = (_props: {
  status: string;
  iconOnly?: boolean;
  compact?: boolean;
}) => {
  const _values = mergeProps(
    {
      iconOnly: false,
      compact: false,
    },
    _props,
  );
  const appearance = derived(() => statuses[_values.status]);

  const color = derived(
    () => pipelineStatusColors[pipelineStatusTone(_values.status)],
  );
  const label = derived(() => pipelineStatusLabel(_values.status));
  const spinning = derived(
    () => _values.status === 'running' || _values.status === 'canceling',
  );
  const borderWidth = derived(() => (_values.compact ? 'border' : 'border-2'));
  const spinner = (
    <span
      class={`size-full rounded-full border-current border-r-transparent motion-safe:not-pointer-coarse:animate-spin ${borderWidth.value}`}
      aria-hidden="true"
    />
  );
  const renderIcon = () => {
    const Icon = appearance.value?.icon ?? CircleDashed;
    const StatusIcon = outlinedStatusIcons[_values.status] ?? Icon;
    const paused = _values.status === 'manual' || _values.status === 'blocked';
    return (
      <span
        role="img"
        aria-label={label.value}
        title={label.value}
        class={`grid shrink-0 place-items-center rounded-full bg-current/10 ${_values.compact ? 'size-3.5' : 'size-6'} ${spinning.value ? '' : `${borderWidth.value} border-current`}`}
        style={{
          color: color.value,
        }}
      >
        {spinning.value ? (
          spinner
        ) : StatusIcon === Clock ? (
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
            <circle cx="8" cy="8" r="1" fill="currentColor" stroke="none" />
          </svg>
        ) : paused ? (
          <svg
            viewBox="0 0 12 12"
            class={_values.compact ? 'size-2' : 'size-3'}
            fill="currentColor"
            aria-hidden="true"
          >
            <rect x="1" width="4" height="12" rx="1.5" />
            <rect x="7" width="4" height="12" rx="1.5" />
          </svg>
        ) : (
          <StatusIcon
            className={_values.compact ? 'size-2' : 'size-3.5'}
            aria-hidden="true"
          />
        )}
      </span>
    );
  };
  return (
    <>
      {(() => {
        const Icon = appearance.value?.icon ?? CircleDashed;
        if (_values.iconOnly) {
          return renderIcon();
        }
        return (
          <span
            class="inline-flex min-w-0 items-center gap-1.5 font-semibold text-xs"
            style={{
              color: color.value,
            }}
          >
            {spinning.value ? (
              <span class="grid size-4 shrink-0">{spinner}</span>
            ) : (
              <Icon className="size-4 shrink-0" aria-hidden="true" />
            )}
            <span>{label.value}</span>
          </span>
        );
      })()}
    </>
  );
};
