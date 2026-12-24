import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { actionClass } from './action-classes';

const reactions = [
  {
    name: 'thumbsup',
    emoji: '👍',
    label: 'review.like',
  },
  {
    name: 'thumbsdown',
    emoji: '👎',
    label: 'review.dislike',
  },
] as const;
const pulseReaction = (button: HTMLButtonElement, reverse: boolean) => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const icon = button.querySelector('[data-mr-reaction-icon]');
  if (!icon) return;
  const id = 'mr-reaction-pop';
  for (const animation of icon.getAnimations()) {
    if (animation.id === id) animation.cancel();
  }
  icon.animate(
    [
      {
        transform: 'scale(1)',
      },
      {
        transform: 'scale(0.84)',
        offset: 0.2,
      },
      {
        transform: `scale(1.24) rotate(${reverse ? 12 : -12}deg)`,
        offset: 0.56,
      },
      {
        transform: 'scale(1) rotate(0)',
      },
    ],
    {
      id,
      duration: 280,
      easing: 'ease-out',
    },
  );
};
type ReactionName = (typeof reactions)[number]['name'];
export const RequestReactions = (_props: {
  read: (name: ReactionName) => {
    count?: number | null;
    selected: boolean;
  };
  toggle: (name: ReactionName) => void;
  canReact: boolean;
  loadFailed: boolean;
  loading: boolean;
  retry: () => void;
  saveError?: string | null;
}) => {
  return (
    <div class="flex flex-wrap items-center gap-1.5">
      {reactions.map(({ name, emoji, label }) => {
        const { count, selected } = _props.read(name);
        return (
          <button
            type="button"
            class={cn(
              actionClass,
              'cursor-pointer disabled:cursor-default disabled:opacity-60 aria-pressed:border-[var(--glass-accent)] aria-pressed:bg-[var(--glass-selected)]',
            )}
            title={t(label)}
            aria-pressed={selected}
            disabled={!_props.canReact}
            onClick={(event) => {
              pulseReaction(event.currentTarget, name === 'thumbsdown');
              void _props.toggle(name);
            }}
          >
            <span class="sr-only">{t(label)} </span>
            <span
              aria-hidden="true"
              class="text-base leading-none"
              data-mr-reaction-icon
            >
              {emoji}
            </span>
            <span class="min-w-[1ch] tabular-nums">{count ?? '—'}</span>
          </button>
        );
      })}
      {_props.loadFailed && (
        <>
          <span role="status" class="text-fg-muted text-xs">
            {t('review.reactionsLoadError')}
          </span>
          <button
            type="button"
            class={actionClass}
            disabled={_props.loading}
            onClick={_props.retry}
          >
            {t('common.retry')}
          </button>
        </>
      )}
      {_props.saveError && (
        <span role="alert" class="text-[var(--color-danger-fg)] text-xs">
          {_props.saveError}
        </span>
      )}
    </div>
  );
};
