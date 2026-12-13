import { ArrowsRotateRight, Check, Plus } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { GitLabUserDC } from '@/shared/api/gitlab/data-contracts';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
export interface UserControls {
  busy: boolean;
  canUpdate: boolean;
  selfId?: number;
  toggle: (user: GitLabUserDC) => void;
  rereview?: (user: GitLabUserDC) => void;
}

export const UserOption = observer(
  ({
    controls,
    selected,
    user,
    approvalRules,
    onKeyboardToggle,
  }: {
    controls: UserControls;
    selected: boolean;
    user: GitLabUserDC;
    approvalRules?: string[];
    onKeyboardToggle: (button: HTMLButtonElement) => void;
  }) => {
    const self = controls.selfId === user.id;
    const rule = approvalRules?.[0];
    const remaining = (approvalRules?.length ?? 0) - 1;
    const hint =
      rule &&
      t('mrMetadata.approvalSuggestion', {
        rules: approvalRules?.join(', '),
      });
    return (
      <li className="flex items-center gap-2">
        <button
          type="button"
          aria-pressed={selected}
          disabled={controls.busy || !controls.canUpdate}
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[var(--glass-hover)] disabled:opacity-60',
            selected && 'bg-[var(--glass-hover)]',
          )}
          onClick={(event) => {
            if (event.detail === 0) onKeyboardToggle(event.currentTarget);
            void controls.toggle(user);
          }}
        >
          <GitlabAvatar
            className="size-7 shrink-0 rounded-full object-cover"
            name={user.name}
            avatarUrl={user.avatar_url}
          />
          <span className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
            <span className="block font-medium">{user.name}</span>
            <span className="flex min-w-0 items-center gap-1.5 text-xs">
              <span className="min-w-0 truncate text-fg-muted">
                @{user.username}
                {self && ` • ${t('mrMetadata.you')}`}
              </span>
              {rule && (
                <span
                  aria-hidden
                  title={hint}
                  className="flex min-w-0 max-w-[60%] shrink-0 items-center gap-1 rounded bg-[var(--glass-selected)] px-1 text-[var(--glass-accent)]"
                >
                  <span className="truncate">{rule}</span>
                  {remaining > 0 && (
                    <span className="shrink-0 tabular-nums">+{remaining}</span>
                  )}
                </span>
              )}
            </span>
            {hint && <span className="sr-only">{hint}</span>}
          </span>
          <span
            aria-hidden
            className={cn(
              'grid size-6 shrink-0 place-items-center rounded-md',
              selected ? 'text-[var(--glass-accent)]' : 'text-fg-muted',
            )}
          >
            {selected ? (
              <Check className="size-4" />
            ) : (
              <Plus className="size-4" />
            )}
          </span>
        </button>
        {selected && controls.canUpdate && !self && controls.rereview && (
          <button
            type="button"
            className="glass-control grid size-8 shrink-0 place-items-center rounded-lg"
            disabled={controls.busy}
            aria-label={t('mrMetadata.requestRereview', { name: user.name })}
            title={t('mrMetadata.requestRereview', { name: user.name })}
            onClick={() => void controls.rereview?.(user)}
          >
            <ArrowsRotateRight className="size-4" aria-hidden />
          </button>
        )}
      </li>
    );
  },
);
