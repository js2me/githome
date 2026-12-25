import { createMemo } from 'solid-js';
import type { GitLabUserDC } from '@/shared/api/gitlab/data-contracts';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { ArrowsRotateRight, Check, Plus } from '@/shared/lib/solid/icons';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
export interface UserControls {
  busy: boolean;
  canUpdate: boolean;
  selfId?: number;
  toggle: (user: GitLabUserDC) => void;
  rereview?: (user: GitLabUserDC) => void;
}
export const UserOption = (props: {
  controls: UserControls;
  selected: boolean;
  user: GitLabUserDC;
  approvalRules?: string[];
  onKeyboardToggle: (button: HTMLButtonElement) => void;
}) => {
  const self = () => props.controls.selfId === props.user.id;
  const remaining = () => (props.approvalRules?.length ?? 0) - 1;
  const hint = createMemo(
    () =>
      props.approvalRules?.[0] &&
      t('mrMetadata.approvalSuggestion', {
        rules: props.approvalRules?.join(', '),
      }),
  );
  return (
    <li class="flex items-center gap-2">
      <button
        type="button"
        aria-pressed={props.selected}
        disabled={props.controls.busy || !props.controls.canUpdate}
        class={cn(
          'flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[var(--glass-hover)] disabled:opacity-60',
          props.selected && 'bg-[var(--glass-hover)]',
        )}
        onClick={(event) => {
          if (event.detail === 0) props.onKeyboardToggle(event.currentTarget);
          void props.controls.toggle(props.user);
        }}
      >
        <GitlabAvatar
          className="size-7 shrink-0 rounded-full object-cover"
          name={props.user.name}
          avatarUrl={props.user.avatar_url}
        />
        <span class="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
          <span class="block font-medium">{props.user.name}</span>
          <span class="flex min-w-0 items-center gap-1.5 text-xs">
            <span class="min-w-0 truncate text-fg-muted">
              @{props.user.username}
              {self() && ` • ${t('mrMetadata.you')}`}
            </span>
            {props.approvalRules?.[0] && (
              <span
                aria-hidden="true"
                title={hint()}
                class="flex min-w-0 max-w-[60%] shrink-0 items-center gap-1 rounded bg-[var(--glass-selected)] px-1 text-[var(--glass-accent)]"
              >
                <span class="truncate">{props.approvalRules?.[0]}</span>
                {remaining() > 0 && (
                  <span class="shrink-0 tabular-nums">+{remaining()}</span>
                )}
              </span>
            )}
          </span>
          {hint() && <span class="sr-only">{hint()}</span>}
        </span>
        <span
          aria-hidden="true"
          class={cn(
            'grid size-6 shrink-0 place-items-center rounded-md',
            props.selected ? 'text-[var(--glass-accent)]' : 'text-fg-muted',
          )}
        >
          {props.selected ? (
            <Check className="size-4" />
          ) : (
            <Plus className="size-4" />
          )}
        </span>
      </button>
      {props.selected &&
        props.controls.canUpdate &&
        !self() &&
        props.controls.rereview && (
          <button
            type="button"
            class="glass-control grid size-8 shrink-0 place-items-center rounded-lg"
            disabled={props.controls.busy}
            aria-label={t('mrMetadata.requestRereview', {
              name: props.user.name,
            })}
            title={t('mrMetadata.requestRereview', {
              name: props.user.name,
            })}
            onClick={() => void props.controls.rereview?.(props.user)}
          >
            <ArrowsRotateRight className="size-4" aria-hidden="true" />
          </button>
        )}
    </li>
  );
};
