import { type MessageKey, t } from '@/shared/lib/i18n';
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
export const Reviewer = (props: {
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
  const requestedChanges = () => props.reviewer.state === 'requested_changes';
  const status = () =>
    props.approved && !requestedChanges() ? 'approved' : props.reviewer.state;
  const state = () => reviewerStates[status()];
  return (
    <li class="mr-reviewer flex min-w-0 max-w-full items-center gap-2">
      <span class="relative flex shrink-0">
        <GitlabAvatar
          className="size-7 shrink-0 rounded-full object-cover"
          name={props.reviewer.user.name}
          avatarUrl={props.reviewer.user.avatar_url}
        />
        {props.onRemove && (
          <button
            type="button"
            class="glass-control absolute -end-1.5 -top-1.5 mr-reviewer-remove grid size-5 place-items-center rounded-full hover:text-[var(--color-danger-fg)]"
            aria-label={t('forge.removeReviewer', {
              name: props.reviewer.user.name,
            })}
            disabled={props.removeDisabled}
            onClick={props.onRemove}
          >
            <Xmark className="size-3" aria-hidden="true" />
          </button>
        )}
      </span>
      <span class="grid min-w-0 gap-0.5">
        <GitlabUserPopover
          className="font-medium text-[13px] leading-tight [overflow-wrap:anywhere]"
          user={props.reviewer.user}
        >
          {props.reviewer.user.name}
        </GitlabUserPopover>
        <span class="flex flex-wrap gap-x-2 gap-y-1 text-xs leading-tight">
          <span
            class="mr-review-state inline-flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]"
            data-tone={state()?.tone}
          >
            <span
              aria-hidden="true"
              class="size-1.5 shrink-0 rounded-full bg-current"
            />
            {state() ? t(state().labelKey) : status()}
          </span>
          {props.approved && requestedChanges() && (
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
