import { Check, PencilToLine } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { GithubReviewEvent } from '@/shared/api/github/workspace/review';
import { type MessageKey, t } from '@/shared/lib/i18n';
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

const actions: { event: GithubReviewEvent; text: MessageKey }[] = [
  { event: 'APPROVE', text: 'review.approve' },
  { event: 'REQUEST_CHANGES', text: 'review.requestChanges' },
  { event: 'COMMENT', text: 'forge.submitReview' },
];

export const GithubReviewActions = observer(
  ({ model }: { model: GithubReviewModel }) => {
    const decisions = [...model.reviewerDecisions.values()];
    const approved = decisions.filter(
      ({ state }) => state === 'APPROVED',
    ).length;
    const tone = decisions.some(({ state }) => state === 'CHANGES_REQUESTED')
      ? 'changes'
      : approved
        ? 'success'
        : undefined;
    const request = model.parent.pullRequest.data;
    return (
      <ReviewPanel
        tone={request?.state === 'open' ? tone : undefined}
        error={model.reviewError}
        summary={
          <>
            <ForgeQueryStatus query={model.reviews} />
            {model.reviews.data && (
              <p className="text-fg-muted text-sm">
                {approved ? (
                  <>
                    {t('review.approvalsReceived')} <strong>{approved}</strong>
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
              <ul className="mr-review-people">
                {model.reviewHistory.map((review) => (
                  <li
                    className="min-w-0 border-[var(--glass-border)] border-b pb-2"
                    key={review.id}
                  >
                    <p className="break-words font-semibold text-sm">
                      {review.user?.name || review.user?.login}{' '}
                      <span className="text-fg-muted">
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
              className="grid w-full min-w-0 gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const button = (event.nativeEvent as SubmitEvent).submitter;
                const action = actions.find(
                  ({ event }) => event === button?.getAttribute('value'),
                );
                if (action) void model.submitReview(action.event);
              }}
            >
              <label className="grid gap-2 text-sm">
                {t('forge.reviewSummary')}
                <textarea
                  className="glass-input w-full rounded-lg p-3"
                  disabled={model.pending !== null}
                  rows={3}
                  value={model.reviewDraft}
                  onChange={(event) => model.setReviewDraft(event.target.value)}
                />
              </label>
              <div
                className="mr-review-actions"
                role="group"
                aria-label={t('review.reviewActions')}
                aria-busy={model.pending !== null}
              >
                {actions.map(
                  ({ event, text }) =>
                    (event === 'COMMENT' ||
                      (!model.isOwnPullRequest && !request?.draft)) && (
                      <button
                        key={event}
                        type="submit"
                        value={event}
                        className="mr-review-button"
                        data-primary={event === 'APPROVE' || undefined}
                        disabled={
                          model.pending !== null ||
                          (event !== 'APPROVE' && !model.reviewDraft.trim())
                        }
                      >
                        {event === 'APPROVE' && (
                          <Check className="size-4 shrink-0" aria-hidden />
                        )}
                        {event === 'REQUEST_CHANGES' && (
                          <PencilToLine
                            className="size-4 shrink-0"
                            aria-hidden
                          />
                        )}
                        {t(text)}
                      </button>
                    ),
                )}
              </div>
            </form>
          )
        }
      />
    );
  },
);
