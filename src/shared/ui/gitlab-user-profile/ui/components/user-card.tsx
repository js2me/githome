import { createMemo, For, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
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
export function UserCard(props: {
  user: GitLabUserProfile;
  compact?: boolean;
  connection: GitLabConnection;
}) {
  const Heading = props.compact ? 'h2' : 'h1';
  const memberSince = () => {
    if (!props.user.created_at) return;
    const date = new Date(props.user.created_at);
    if (Number.isFinite(date.valueOf()))
      return date.toLocaleDateString(getLocale(), {
        dateStyle: 'medium',
        timeZone: 'UTC',
      });
  };
  const website = createMemo(() => publicWebHref(props.user.website_url));
  const email = () => props.user.public_email?.trim();
  const details = [
    { label: 'users.jobTitle', value: () => props.user.job_title?.trim() },
    {
      label: 'users.organization',
      value: () => props.user.organization?.trim(),
    },
    { label: 'users.location', value: () => props.user.location?.trim() },
    { label: 'users.memberSince', value: memberSince },
    {
      label: 'users.publicEmail',
      value: email,
      href: () => publicEmailHref(email()),
    },
    {
      label: 'users.website',
      value: () => website() && props.user.website_url?.trim(),
      href: website,
    },
  ] as const;
  return (
    <article
      class={cn(
        'space-y-4 [overflow-wrap:anywhere]',
        !props.compact && 'glass-panel w-full max-w-2xl rounded-xl p-5 sm:p-6',
      )}
    >
      <header class="flex items-center gap-3">
        <GitlabAvatar
          className={cn(
            'shrink-0 rounded-full object-cover text-xl',
            props.compact ? 'size-12' : 'size-16',
          )}
          name={props.user.name || props.user.username}
          avatarUrl={props.user.avatar_url}
          connection={props.connection}
        />
        <div class="min-w-0">
          <Dynamic
            component={Heading}
            class={cn('font-semibold', props.compact ? 'text-lg' : 'text-2xl')}
          >
            {props.user.name || props.user.username}
          </Dynamic>
          <p class="text-fg-muted">
            @{props.user.username}
            {props.user.pronouns && ` · ${props.user.pronouns}`}
          </p>
        </div>
      </header>
      {props.user.bio?.trim() && (
        <p class="whitespace-pre-wrap">{props.user.bio.trim()}</p>
      )}
      <dl class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 gap-y-1.5 text-sm empty:hidden">
        <For each={details}>
          {(detail) => (
            <Show when={detail.value()}>
              {(value) => (
                <div class="col-span-2 grid grid-cols-subgrid">
                  <dt class="text-fg-muted">{t(detail.label)}</dt>
                  <dd>
                    <Show
                      when={'href' in detail && detail.href()}
                      fallback={value()}
                    >
                      {(href) => (
                        <a
                          class="text-fg-link hover:underline"
                          href={href()}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {value()}
                        </a>
                      )}
                    </Show>
                  </dd>
                </div>
              )}
            </Show>
          )}
        </For>
      </dl>
      <ProfileActions
        username={props.user.username}
        analyticsHref={
          props.compact
            ? undefined
            : userAnalyticsHref(props.connection.id, props.user)
        }
        profileHref={gitlabProfileHref(props.user, props.connection.gitlabUrl)}
      />
    </article>
  );
}
