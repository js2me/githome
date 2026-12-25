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
    <>
      {(() => {
        if (!props.actor) return null;
        const avatar = props.actor.avatar_url?.startsWith('data:image/svg+xml,')
          ? props.actor.avatar_url
          : httpLink(props.actor.avatar_url, props.base);
        const label = props.actor.username
          ? `${props.actor.name} (@${props.actor.username})`
          : props.actor.name;
        const contents = avatar ? (
          <img
            class="size-full rounded-full object-cover"
            src={avatar}
            alt=""
            loading="lazy"
          />
        ) : (
          <span aria-hidden="true">{props.actor.name.slice(0, 1)}</span>
        );
        const style = `deployment-avatar ${props.compact ? 'size-5 text-xs' : 'size-7 text-sm'}`;
        return props.href ? (
          <Link
            className={style}
            title={label}
            aria-label={label}
            href={props.href}
          >
            {contents}
          </Link>
        ) : (
          <span class={style} title={label} aria-label={label}>
            {contents}
          </span>
        );
      })()}
    </>
  );
};
