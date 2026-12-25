import { createMemo, For } from 'solid-js';
import type { GithubReviewEvent } from '@/shared/api/github/workspace/review';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { Check, PencilToLine } from '@/shared/lib/solid/icons';
import { Markdown } from '@/shared/ui/markdown/ui';
import { ReviewPanel } from '@/widgets/request-review/ui/components/review/review-panel';
import type { GithubReviewModel } from '../../../model/github/review';
import { ForgeQueryStatus } from '../query-status';
import { GithubReviewers } from './pull-request/reviewers';

const labels = {
  APPROVED: 'review.approved',
  CHANGES_REQUESTED: 'review.changesRequested',
  COMMENTED: 'review.comments',
  DISMISSED: 'forge.reviewDismissed',
  PENDING: 'forge.submitReview',
} satisfies Record<string, MessageKey>;
const actions: {
  event: GithubReviewEvent;
  text: MessageKey;
}[] = [
  {
    event: 'APPROVE',
    text: 'review.approve',
  },
  {
    event: 'REQUEST_CHANGES',
    text: 'review.requestChanges',
  },
  {
    event: 'COMMENT',
    text: 'forge.submitReview',
  },
];
export const GithubReviewActions = ({
  model,
}: {
  model: GithubReviewModel;
}) => {
  const decisions = createMemo(() => [...model.reviewerDecisions.values()]);
  const approved = createMemo(
    () => decisions().filter(({ state }) => state === 'APPROVED').length,
  );

  return (
    <ReviewPanel
      tone={
        model.parent.pullRequest.data?.state === 'open'
          ? decisions().some(({ state }) => state === 'CHANGES_REQUESTED')
            ? 'changes'
            : approved()
              ? 'success'
              : undefined
          : undefined
      }
      error={model.reviewError}
      summary={
        <>
          <ForgeQueryStatus query={model.reviews} />
          {model.reviews.data && (
            <p class="text-fg-muted text-sm">
              {approved() ? (
                <>
                  {t('review.approvalsReceived')} <strong>{approved()}</strong>
                </>
              ) : (
                t('review.noApprovalsYet')
              )}
            </p>
          )}
        </>
      }
      people={
        <>
          <GithubReviewers model={model} />
          {model.reviewHistory.length > 0 && (
            <ul class="mr-review-people">
              {model.reviewHistory.map((review) => (
                <li class="min-w-0 border-[var(--glass-border)] border-b pb-2">
                  <p class="break-words font-semibold text-sm">
                    {review.user?.name || review.user?.login}{' '}
                    <span class="text-fg-muted">
                      · {t(labels[review.state])}
                    </span>
                  </p>
                  {review.body && <Markdown text={review.body} />}
                </li>
              ))}
            </ul>
          )}
        </>
      }
      actions={
        model.canComment && (
          <form
            class="grid w-full min-w-0 gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const button = (event as SubmitEvent).submitter;
              const action = actions.find(
                ({ event }) => event === button?.getAttribute('value'),
              );
              if (action) void model.submitReview(action.event);
            }}
          >
            <label class="grid gap-2 text-sm">
              {t('forge.reviewSummary')}
              <textarea
                class="glass-input w-full rounded-lg p-3"
                disabled={model.pending !== null}
                rows={3}
                value={model.reviewDraft}
                onInput={(event) => model.setReviewDraft(event.target.value)}
              />
            </label>
            <div
              class="mr-review-actions"
              role="group"
              aria-label={t('review.reviewActions')}
              aria-busy={model.pending !== null}
            >
              <For
                each={actions.filter(
                  ({ event }) =>
                    event === 'COMMENT' ||
                    (!model.isOwnPullRequest &&
                      !model.parent.pullRequest.data?.draft),
                )}
              >
                {({ event, text }) => (
                  <button
                    type="submit"
                    value={event}
                    class="mr-review-button"
                    data-primary={event === 'APPROVE' || undefined}
                    disabled={
                      model.pending !== null ||
                      (event !== 'APPROVE' && !model.reviewDraft.trim())
                    }
                  >
                    {event === 'APPROVE' && (
                      <Check className="size-4 shrink-0" aria-hidden="true" />
                    )}
                    {event === 'REQUEST_CHANGES' && (
                      <PencilToLine
                        className="size-4 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {t(text)}
                  </button>
                )}
              </For>
            </div>
          </form>
        )
      }
    />
  );
};
