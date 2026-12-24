import { mergeProps } from 'solid-js';
import type { EnvironmentActor } from '@/shared/api/gitlab/endpoints/environments/types';
import { httpLink } from '@/shared/api/gitlab/endpoints/merge-requests/environments/environment-links';
import { Link } from '@/shared/ui/route-link/ui';
export const HistoryAvatar = (_props: {
  actor?: EnvironmentActor | null;
  base: string;
  href?: string;
  compact?: boolean;
}) => {
  const _values = mergeProps(
    {
      compact: false,
    },
    _props,
  );
  return (
    <>
      {(() => {
        if (!_values.actor) return null;
        const avatar = _values.actor.avatar_url?.startsWith(
          'data:image/svg+xml,',
        )
          ? _values.actor.avatar_url
          : httpLink(_values.actor.avatar_url, _values.base);
        const label = _values.actor.username
          ? `${_values.actor.name} (@${_values.actor.username})`
          : _values.actor.name;
        const contents = avatar ? (
          <img
            class="size-full rounded-full object-cover"
            src={avatar}
            alt=""
            loading="lazy"
          />
        ) : (
          <span aria-hidden="true">{_values.actor.name.slice(0, 1)}</span>
        );
        const style = `deployment-avatar ${_values.compact ? 'size-5 text-xs' : 'size-7 text-sm'}`;
        return _values.href ? (
          <Link
            className={style}
            title={label}
            aria-label={label}
            href={_values.href}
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
