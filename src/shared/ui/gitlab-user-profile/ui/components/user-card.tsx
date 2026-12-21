import { observer } from 'mobx-react-lite';
import type { GitLabUserProfile } from '@/shared/api/gitlab/endpoints/get-user-profile';
import { cn } from '@/shared/lib/cn';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { getLocale, t } from '@/shared/lib/i18n';
import { userAnalyticsHref } from '@/shared/lib/navigation/user-profile';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import {
  gitlabProfileHref,
  publicEmailHref,
  publicWebHref,
} from '../../model/profile-links';
import { ProfileActions } from './profile-actions';

export const UserCard = observer(function UserCard({
  user,
  compact,
  connection,
}: {
  user: GitLabUserProfile;
  compact?: boolean;
  connection: GitLabConnection;
}) {
  const Heading = compact ? 'h2' : 'h1';
  const createdAt = user.created_at ? new Date(user.created_at) : undefined;
  const memberSince =
    createdAt && Number.isFinite(createdAt.valueOf())
      ? createdAt.toLocaleDateString(getLocale(), {
          dateStyle: 'medium',
          timeZone: 'UTC',
        })
      : undefined;
  const website = publicWebHref(user.website_url);
  const email = user.public_email?.trim();
  const details = [
    { label: t('users.jobTitle'), value: user.job_title?.trim() },
    { label: t('users.organization'), value: user.organization?.trim() },
    { label: t('users.location'), value: user.location?.trim() },
    { label: t('users.memberSince'), value: memberSince },
    {
      label: t('users.publicEmail'),
      value: email,
      href: publicEmailHref(email),
    },
    {
      label: t('users.website'),
      value: website && user.website_url?.trim(),
      href: website,
    },
  ].filter(({ value }) => value);

  return (
    <article
      className={cn(
        'space-y-4 [overflow-wrap:anywhere]',
        !compact && 'glass-panel w-full max-w-2xl rounded-xl p-5 sm:p-6',
      )}
    >
      <header className="flex items-center gap-3">
        <GitlabAvatar
          className={cn(
            'shrink-0 rounded-full object-cover text-xl',
            compact ? 'size-12' : 'size-16',
          )}
          name={user.name || user.username}
          avatarUrl={user.avatar_url}
          connection={connection}
        />
        <div className="min-w-0">
          <Heading
            className={cn('font-semibold', compact ? 'text-lg' : 'text-2xl')}
          >
            {user.name || user.username}
          </Heading>
          <p className="text-fg-muted">
            @{user.username}
            {user.pronouns && ` · ${user.pronouns}`}
          </p>
        </div>
      </header>
      {user.bio?.trim() && (
        <p className="whitespace-pre-wrap">{user.bio.trim()}</p>
      )}
      {details.length > 0 && (
        <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 gap-y-1.5 text-sm">
          {details.map(({ label, value, href }) => (
            <div className="col-span-2 grid grid-cols-subgrid" key={label}>
              <dt className="text-fg-muted">{label}</dt>
              <dd>
                {href ? (
                  <a
                    className="text-fg-link hover:underline"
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
        username={user.username}
        analyticsHref={
          compact ? undefined : userAnalyticsHref(connection.id, user)
        }
        profileHref={gitlabProfileHref(user, connection.gitlabUrl)}
      />
    </article>
  );
});
