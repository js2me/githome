import { withPropsViewModel } from 'mobx-view-model-solid';
import { Dynamic } from 'solid-js/web';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import {
  Check,
  ChevronDown,
  LogoGitlab,
  Person,
} from '@/shared/lib/solid/icons';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { ConnectionButtonVM } from '../../../model/accounts/connection-button';
export const ConnectionButton = withPropsViewModel(
  ConnectionButtonVM,
  ({ model }) => {
    const trigger = derived(() => model.payload.placement === 'trigger');
    const profileTrigger = derived(
      () => trigger.value && model.payload.showProfile,
    );
    const getFallbackIcon = () =>
      model.gitlabConnection ? LogoGitlab : Person;
    return (
      <button
        class={
          trigger.value
            ? profileTrigger.value
              ? 'home-profile-button'
              : 'glass-control flex min-h-8 w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-start'
            : 'flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left hover:bg-[var(--glass-hover)] aria-pressed:bg-[var(--glass-selected)]'
        }
        type="button"
        aria-label={
          trigger.value
            ? t('forge.switchAccountLabel', {
                name: model.label,
              })
            : model.label
        }
        aria-haspopup={trigger.value ? 'dialog' : undefined}
        aria-expanded={trigger.value ? model.payload.expanded : undefined}
        aria-controls={model.payload.controls}
        aria-pressed={trigger.value ? undefined : model.payload.selected}
        title={model.label}
        onClick={model.payload.onClick}
      >
        {model.gitlabConnection &&
        model.profile &&
        (model.name || model.profile.avatarUrl) ? (
          <GitlabAvatar
            className={
              profileTrigger.value
                ? 'home-profile-avatar'
                : trigger.value
                  ? 'size-5 shrink-0 rounded-sm object-cover'
                  : 'size-8 shrink-0 rounded-full object-cover'
            }
            connection={model.gitlabConnection}
            avatarUrl={model.profile.avatarUrl}
            name={model.name || model.host}
          />
        ) : (
          <Dynamic
            component={getFallbackIcon()}
            className={cn(
              'shrink-0 text-fg-muted',
              profileTrigger.value ? 'home-profile-avatar p-1.5' : 'size-4',
            )}
            aria-hidden="true"
          />
        )}
        <span class="min-w-0 flex-1">
          <span
            class={
              profileTrigger.value
                ? 'home-profile-name'
                : trigger.value
                  ? 'block truncate font-semibold text-xs'
                  : 'block truncate font-semibold text-sm leading-4'
            }
          >
            {model.name || model.label}
          </span>
          {profileTrigger.value && model.profile?.username && (
            <span class="home-profile-username">@{model.profile.username}</span>
          )}
          {model.name && !(profileTrigger.value && model.profile?.username) && (
            <span class="block truncate text-[11px] text-fg-muted leading-3.5">
              {model.host}
            </span>
          )}
        </span>
        {trigger.value && (
          <ChevronDown
            className="size-3 shrink-0 text-fg-muted"
            aria-hidden="true"
          />
        )}
        {!trigger.value && model.payload.selected && (
          <Check
            className="size-4 shrink-0 text-[var(--glass-accent)]"
            aria-hidden="true"
          />
        )}
      </button>
    );
  },
);
