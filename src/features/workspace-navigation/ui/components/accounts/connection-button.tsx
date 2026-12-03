import { Check, ChevronDown, LogoGitlab, Person } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { ConnectionButtonVM } from '../../../model/accounts/connection-button';

export const ConnectionButton = withPropsViewModel(
  ConnectionButtonVM,
  ({ model }) => {
    const { placement, showProfile, selected, expanded, controls, onClick } =
      model.payload;
    const { name, host, label, profile, gitlabConnection } = model;
    const trigger = placement === 'trigger';
    const profileTrigger = trigger && showProfile;
    const FallbackIcon = gitlabConnection ? LogoGitlab : Person;

    return (
      <button
        className={
          trigger
            ? profileTrigger
              ? 'home-profile-button'
              : 'glass-control flex min-h-8 w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-start'
            : 'flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left hover:bg-[var(--glass-hover)] aria-pressed:bg-[var(--glass-selected)]'
        }
        type="button"
        aria-label={
          trigger ? t('forge.switchAccountLabel', { name: label }) : label
        }
        aria-haspopup={trigger ? 'dialog' : undefined}
        aria-expanded={trigger ? expanded : undefined}
        aria-controls={controls}
        aria-pressed={trigger ? undefined : selected}
        title={label}
        onClick={onClick}
      >
        {gitlabConnection && profile && (name || profile.avatarUrl) ? (
          <GitlabAvatar
            className={
              profileTrigger
                ? 'home-profile-avatar'
                : trigger
                  ? 'size-5 shrink-0 rounded-sm object-cover'
                  : 'size-8 shrink-0 rounded-full object-cover'
            }
            connection={gitlabConnection}
            avatarUrl={profile.avatarUrl}
            name={name || host}
          />
        ) : (
          <FallbackIcon
            className={cn(
              'shrink-0 text-fg-muted',
              profileTrigger ? 'home-profile-avatar p-1.5' : 'size-4',
            )}
            aria-hidden
          />
        )}
        <span className="min-w-0 flex-1">
          <span
            className={
              profileTrigger
                ? 'home-profile-name'
                : trigger
                  ? 'block truncate font-semibold text-xs'
                  : 'block truncate font-semibold text-sm leading-4'
            }
          >
            {name || label}
          </span>
          {profileTrigger && profile?.username && (
            <span className="home-profile-username">@{profile.username}</span>
          )}
          {name && !(profileTrigger && profile?.username) && (
            <span className="block truncate text-[11px] text-fg-muted leading-3.5">
              {host}
            </span>
          )}
        </span>
        {trigger && (
          <ChevronDown className="size-3 shrink-0 text-fg-muted" aria-hidden />
        )}
        {!trigger && selected && (
          <Check
            className="size-4 shrink-0 text-[var(--glass-accent)]"
            aria-hidden
          />
        )}
      </button>
    );
  },
);
