import { createMemo, For } from 'solid-js';
import { requestReactions } from '@/entities/gitlab-merge-requests/model/reactions';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { actionClass } from './action-classes';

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
type ReactionName = (typeof requestReactions)[number]['name'];
export const RequestReactions = (props: {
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
      <For each={requestReactions}>
        {({ name, emoji, label }) => {
          const reaction = createMemo(() => props.read(name));
          return (
            <button
              type="button"
              class={cn(
                actionClass,
                'cursor-pointer disabled:cursor-default disabled:opacity-60 aria-pressed:border-[var(--glass-accent)] aria-pressed:bg-[var(--glass-selected)]',
              )}
              title={t(label)}
              aria-pressed={reaction().selected}
              disabled={!props.canReact}
              onClick={(event) => {
                pulseReaction(event.currentTarget, name === 'thumbsdown');
                void props.toggle(name);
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
              <span class="min-w-[1ch] tabular-nums">
                {reaction().count ?? '—'}
              </span>
            </button>
          );
        }}
      </For>
      {props.loadFailed && (
        <>
          <span role="status" class="text-fg-muted text-xs">
            {t('review.reactionsLoadError')}
          </span>
          <button
            type="button"
            class={actionClass}
            disabled={props.loading}
            onClick={props.retry}
          >
            {t('common.retry')}
          </button>
        </>
      )}
      {props.saveError && (
        <span role="alert" class="text-[var(--color-danger-fg)] text-xs">
          {props.saveError}
        </span>
      )}
    </div>
  );
};
