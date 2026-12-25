import { Show } from 'solid-js';
import type { EnvironmentActor } from '@/shared/api/gitlab/endpoints/environments/types';
import { httpLink } from '@/shared/api/gitlab/endpoints/merge-requests/environments/environment-links';
import { Link } from '@/shared/ui/route-link/ui';
export const HistoryAvatar = (props: {
  actor?: EnvironmentActor | null;
  base: string;
  href?: string;
  compact?: boolean;
}) => {
  return (
    <Show when={props.actor} keyed>
      {(actor) => {
        const avatar = () =>
          actor.avatar_url?.startsWith('data:image/svg+xml,')
            ? actor.avatar_url
            : httpLink(actor.avatar_url, props.base);
        const label = actor.username
          ? `${actor.name} (@${actor.username})`
          : actor.name;
        const contents = (
          <Show
            when={avatar()}
            fallback={<span aria-hidden="true">{actor.name.slice(0, 1)}</span>}
          >
            {(src) => (
              <img
                class="size-full rounded-full object-cover"
                src={src()}
                alt=""
                loading="lazy"
              />
            )}
          </Show>
        );
        const style = () =>
          `deployment-avatar ${props.compact ? 'size-5 text-xs' : 'size-7 text-sm'}`;

        return (
          <>
            {props.href ? (
              <Link
                className={style()}
                title={label}
                aria-label={label}
                href={props.href}
              >
                {contents}
              </Link>
            ) : (
              <span class={style()} title={label} aria-label={label}>
                {contents}
              </span>
            )}
          </>
        );
      }}
    </Show>
  );
};
