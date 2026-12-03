import { Link } from 'mobx-route/react';
import type { EnvironmentActor } from '@/shared/api/gitlab/endpoints/environments/types';
import { httpLink } from '@/shared/api/gitlab/endpoints/merge-requests/environments/environment-links';

export const HistoryAvatar = ({
  actor,
  base,
  href,
  compact = false,
}: {
  actor?: EnvironmentActor | null;
  base: string;
  href?: string;
  compact?: boolean;
}) => {
  if (!actor) return null;
  const avatar = actor.avatar_url?.startsWith('data:image/svg+xml,')
    ? actor.avatar_url
    : httpLink(actor.avatar_url, base);
  const label = actor.username
    ? `${actor.name} (@${actor.username})`
    : actor.name;
  const contents = avatar ? (
    <img
      className="size-full rounded-full object-cover"
      src={avatar}
      alt=""
      loading="lazy"
    />
  ) : (
    <span aria-hidden>{actor.name.slice(0, 1)}</span>
  );
  const style = `deployment-avatar ${compact ? 'size-5 text-xs' : 'size-7 text-sm'}`;
  return href ? (
    <Link className={style} title={label} aria-label={label} href={href}>
      {contents}
    </Link>
  ) : (
    <span className={style} title={label} aria-label={label}>
      {contents}
    </span>
  );
};
