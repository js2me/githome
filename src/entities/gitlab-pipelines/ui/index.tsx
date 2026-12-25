import { Match, Switch } from 'solid-js';
import { Dynamic } from 'solid-js/web';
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
  const spinning = () =>
    props.status === 'running' || props.status === 'canceling';
  const icon = () => {
    const appearance = statuses[props.status];
    if (props.iconOnly && appearance?.outlined) return appearance.outlined;
    return appearance?.icon ?? CircleDashed;
  };
  const label = () => pipelineStatusLabel(props.status);
  const border = () => (props.compact ? 'border' : 'border-2');
  return (
    <span
      role={props.iconOnly ? 'img' : undefined}
      aria-label={props.iconOnly ? label() : undefined}
      title={props.iconOnly ? label() : undefined}
      class={
        props.iconOnly
          ? `grid shrink-0 place-items-center rounded-full bg-current/10 ${props.compact ? 'size-3.5' : 'size-6'} ${spinning() ? '' : `${border()} border-current`}`
          : 'inline-flex min-w-0 items-center gap-1.5 font-semibold text-xs'
      }
      style={{ color: pipelineStatusColors[pipelineStatusTone(props.status)] }}
    >
      <Switch
        fallback={
          <Dynamic
            component={icon()}
            className={
              !props.iconOnly
                ? 'size-4 shrink-0'
                : props.compact
                  ? 'size-2'
                  : 'size-3.5'
            }
            aria-hidden="true"
          />
        }
      >
        <Match when={spinning()}>
          <span
            class={`rounded-full border-current border-r-transparent motion-safe:not-pointer-coarse:animate-spin ${props.iconOnly ? 'size-full' : 'size-4 shrink-0'} ${border()}`}
            aria-hidden="true"
          />
        </Match>
        <Match when={props.iconOnly && icon() === Clock}>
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
        </Match>
        <Match when={props.iconOnly && icon() === CirclePause}>
          <svg
            viewBox="0 0 12 12"
            class={props.compact ? 'size-2' : 'size-3'}
            fill="currentColor"
            aria-hidden="true"
          >
            <rect x="1" width="4" height="12" rx="1.5" />
            <rect x="7" width="4" height="12" rx="1.5" />
          </svg>
        </Match>
      </Switch>
      {!props.iconOnly && <span>{label()}</span>}
    </span>
  );
};
