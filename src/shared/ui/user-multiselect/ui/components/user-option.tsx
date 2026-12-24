import type { GitLabUserDC } from '@/shared/api/gitlab/data-contracts';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ArrowsRotateRight, Check, Plus } from '@/shared/lib/solid/icons';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
export interface UserControls {
  busy: boolean;
  canUpdate: boolean;
  selfId?: number;
  toggle: (user: GitLabUserDC) => void;
  rereview?: (user: GitLabUserDC) => void;
}
export const UserOption = (_props: {
  controls: UserControls;
  selected: boolean;
  user: GitLabUserDC;
  approvalRules?: string[];
  onKeyboardToggle: (button: HTMLButtonElement) => void;
}) => {
  const self = derived(() => _props.controls.selfId === _props.user.id);
  const rule = derived(() => _props.approvalRules?.[0]);
  const remaining = derived(() => (_props.approvalRules?.length ?? 0) - 1);
  const hint = derived(
    () =>
      rule.value &&
      t('mrMetadata.approvalSuggestion', {
        rules: _props.approvalRules?.join(', '),
      }),
  );
  return (
    <li class="flex items-center gap-2">
      <button
        type="button"
        aria-pressed={_props.selected}
        disabled={_props.controls.busy || !_props.controls.canUpdate}
        class={cn(
          'flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[var(--glass-hover)] disabled:opacity-60',
          _props.selected && 'bg-[var(--glass-hover)]',
        )}
        onClick={(event) => {
          if (event.detail === 0) _props.onKeyboardToggle(event.currentTarget);
          void _props.controls.toggle(_props.user);
        }}
      >
        <GitlabAvatar
          className="size-7 shrink-0 rounded-full object-cover"
          name={_props.user.name}
          avatarUrl={_props.user.avatar_url}
        />
        <span class="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
          <span class="block font-medium">{_props.user.name}</span>
          <span class="flex min-w-0 items-center gap-1.5 text-xs">
            <span class="min-w-0 truncate text-fg-muted">
              @{_props.user.username}
              {self.value && ` • ${t('mrMetadata.you')}`}
            </span>
            {rule.value && (
              <span
                aria-hidden="true"
                title={hint.value}
                class="flex min-w-0 max-w-[60%] shrink-0 items-center gap-1 rounded bg-[var(--glass-selected)] px-1 text-[var(--glass-accent)]"
              >
                <span class="truncate">{rule.value}</span>
                {remaining.value > 0 && (
                  <span class="shrink-0 tabular-nums">+{remaining.value}</span>
                )}
              </span>
            )}
          </span>
          {hint.value && <span class="sr-only">{hint.value}</span>}
        </span>
        <span
          aria-hidden="true"
          class={cn(
            'grid size-6 shrink-0 place-items-center rounded-md',
            _props.selected ? 'text-[var(--glass-accent)]' : 'text-fg-muted',
          )}
        >
          {_props.selected ? (
            <Check className="size-4" />
          ) : (
            <Plus className="size-4" />
          )}
        </span>
      </button>
      {_props.selected &&
        _props.controls.canUpdate &&
        !self.value &&
        _props.controls.rereview && (
          <button
            type="button"
            class="glass-control grid size-8 shrink-0 place-items-center rounded-lg"
            disabled={_props.controls.busy}
            aria-label={t('mrMetadata.requestRereview', {
              name: _props.user.name,
            })}
            title={t('mrMetadata.requestRereview', {
              name: _props.user.name,
            })}
            onClick={() => void _props.controls.rereview?.(_props.user)}
          >
            <ArrowsRotateRight className="size-4" aria-hidden="true" />
          </button>
        )}
    </li>
  );
};
