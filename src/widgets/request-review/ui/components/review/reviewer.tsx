import { type MessageKey, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { Check, Xmark } from '@/shared/lib/solid/icons';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';

const reviewerStates: Record<
  string,
  {
    labelKey: MessageKey;
    tone?: string;
  }
> = {
  reviewed: {
    labelKey: 'review.reviewComplete',
    tone: 'success',
  },
  approved: {
    labelKey: 'review.approved2',
    tone: 'success',
  },
  requested_changes: {
    labelKey: 'review.changesRequested2',
    tone: 'changes',
  },
  reviewing: {
    labelKey: 'review.reviewInProgress',
    tone: 'active',
  },
  review_started: {
    labelKey: 'review.reviewInProgress',
    tone: 'active',
  },
  unapproved: {
    labelKey: 'review.approvalRevoked',
  },
  unreviewed: {
    labelKey: 'review.awaitingReview',
  },
};
export const Reviewer = (_props: {
  reviewer: {
    user: {
      id?: number;
      username?: string;
      name: string;
      avatar_url?: string | null;
    };
    state: string;
  };
  approved: boolean;
  onRemove?: () => void;
  removeDisabled?: boolean;
}) => {
  const requestedChanges = derived(
    () => _props.reviewer.state === 'requested_changes',
  );
  const status = derived(() =>
    _props.approved && !requestedChanges.value
      ? 'approved'
      : _props.reviewer.state,
  );
  const state = derived(() => reviewerStates[status.value]);
  return (
    <li class="mr-reviewer flex min-w-0 max-w-full items-center gap-2">
      <span class="relative flex shrink-0">
        <GitlabAvatar
          className="size-7 shrink-0 rounded-full object-cover"
          name={_props.reviewer.user.name}
          avatarUrl={_props.reviewer.user.avatar_url}
        />
        {_props.onRemove && (
          <button
            type="button"
            class="glass-control absolute -end-1.5 -top-1.5 mr-reviewer-remove grid size-5 place-items-center rounded-full hover:text-[var(--color-danger-fg)]"
            aria-label={t('forge.removeReviewer', {
              name: _props.reviewer.user.name,
            })}
            disabled={_props.removeDisabled}
            onClick={_props.onRemove}
          >
            <Xmark className="size-3" aria-hidden="true" />
          </button>
        )}
      </span>
      <span class="grid min-w-0 gap-0.5">
        <GitlabUserPopover
          className="font-medium text-[13px] leading-tight [overflow-wrap:anywhere]"
          user={_props.reviewer.user}
        >
          {_props.reviewer.user.name}
        </GitlabUserPopover>
        <span class="flex flex-wrap gap-x-2 gap-y-1 text-xs leading-tight">
          <span
            class="mr-review-state inline-flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]"
            data-tone={state.value?.tone}
          >
            <span
              aria-hidden="true"
              class="size-1.5 shrink-0 rounded-full bg-current"
            />
            {state.value ? t(state.value.labelKey) : status.value}
          </span>
          {_props.approved && requestedChanges.value && (
            <span
              class="mr-review-state inline-flex items-center gap-1"
              data-tone="success"
            >
              <Check className="size-3" aria-hidden="true" />{' '}
              {t('review.approved2')}
            </span>
          )}
        </span>
      </span>
    </li>
  );
};
