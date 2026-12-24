import { Dynamic } from 'solid-js/web';
import type { GitLabUserProfile } from '@/shared/api/gitlab/endpoints/get-user-profile';
import { cn } from '@/shared/lib/cn';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { getLocale, t } from '@/shared/lib/i18n';
import { userAnalyticsHref } from '@/shared/lib/navigation/user-profile';
import { derived } from '@/shared/lib/solid/dom';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import {
  gitlabProfileHref,
  publicEmailHref,
  publicWebHref,
} from '../../model/profile-links';
import { ProfileActions } from './profile-actions';
export const UserCard = function UserCard(_props: {
  user: GitLabUserProfile;
  compact?: boolean;
  connection: GitLabConnection;
}) {
  const Heading = _props.compact ? 'h2' : 'h1';
  const createdAt = derived(() =>
    _props.user.created_at ? new Date(_props.user.created_at) : undefined,
  );
  const memberSince = derived(() =>
    createdAt.value && Number.isFinite(createdAt.value.valueOf())
      ? createdAt.value.toLocaleDateString(getLocale(), {
          dateStyle: 'medium',
          timeZone: 'UTC',
        })
      : undefined,
  );
  const website = derived(() => publicWebHref(_props.user.website_url));
  const email = derived(() => _props.user.public_email?.trim());
  const details = derived(() =>
    [
      {
        label: t('users.jobTitle'),
        value: _props.user.job_title?.trim(),
      },
      {
        label: t('users.organization'),
        value: _props.user.organization?.trim(),
      },
      {
        label: t('users.location'),
        value: _props.user.location?.trim(),
      },
      {
        label: t('users.memberSince'),
        value: memberSince.value,
      },
      {
        label: t('users.publicEmail'),
        value: email.value,
        href: publicEmailHref(email.value),
      },
      {
        label: t('users.website'),
        value: website.value && _props.user.website_url?.trim(),
        href: website.value,
      },
    ].filter(({ value }) => value),
  );
  return (
    <article
      class={cn(
        'space-y-4 [overflow-wrap:anywhere]',
        !_props.compact && 'glass-panel w-full max-w-2xl rounded-xl p-5 sm:p-6',
      )}
    >
      <header class="flex items-center gap-3">
        <GitlabAvatar
          className={cn(
            'shrink-0 rounded-full object-cover text-xl',
            _props.compact ? 'size-12' : 'size-16',
          )}
          name={_props.user.name || _props.user.username}
          avatarUrl={_props.user.avatar_url}
          connection={_props.connection}
        />
        <div class="min-w-0">
          <Dynamic
            component={Heading}
            class={cn('font-semibold', _props.compact ? 'text-lg' : 'text-2xl')}
          >
            {_props.user.name || _props.user.username}
          </Dynamic>
          <p class="text-fg-muted">
            @{_props.user.username}
            {_props.user.pronouns && ` · ${_props.user.pronouns}`}
          </p>
        </div>
      </header>
      {_props.user.bio?.trim() && (
        <p class="whitespace-pre-wrap">{_props.user.bio.trim()}</p>
      )}
      {details.value.length > 0 && (
        <dl class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 gap-y-1.5 text-sm">
          {details.value.map(({ label, value, href }) => (
            <div class="col-span-2 grid grid-cols-subgrid">
              <dt class="text-fg-muted">{label}</dt>
              <dd>
                {href ? (
                  <a
                    class="text-fg-link hover:underline"
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {value}
                  </a>
                ) : (
                  value
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <ProfileActions
        username={_props.user.username}
        analyticsHref={
          _props.compact
            ? undefined
            : userAnalyticsHref(_props.connection.id, _props.user)
        }
        profileHref={gitlabProfileHref(
          _props.user,
          _props.connection.gitlabUrl,
        )}
      />
    </article>
  );
};
