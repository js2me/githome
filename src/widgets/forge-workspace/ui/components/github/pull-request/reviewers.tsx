import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { Reviewer } from '@/widgets/request-review/ui/components/review/reviewer';
import type { GithubReviewModel } from '../../../../model/github/review';
import { ForgeQueryStatus } from '../../query-status';

export const GithubReviewers = observer(
  ({ model }: { model: GithubReviewModel }) => {
    const actions = model.pullActions;
    const { reviewers, canRequestReview, busy } = actions;
    const requested = reviewers.data?.users ?? [];
    const people = new Map<
      string,
      { name: string; avatar_url?: string | null; state: string }
    >(
      requested.flatMap((user) =>
        user.username
          ? [
              [
                user.username,
                {
                  name: user.name,
                  avatar_url: user.avatarUrl,
                  state: 'unreviewed',
                },
              ] as const,
            ]
          : [],
      ),
    );
    for (const [username, review] of model.reviewerDecisions) {
      const user = review.user;
      if (!user) continue;
      people.set(username, {
        name: user.name || user.login,
        avatar_url: user.avatar_url,
        state:
          review.state === 'APPROVED'
            ? 'approved'
            : review.state === 'CHANGES_REQUESTED'
              ? 'requested_changes'
              : 'reviewed',
      });
    }
    return (
      <div className="mr-review-people">
        <div className="min-w-0 space-y-2">
          <h3 className="font-semibold text-fg-muted text-sm">
            {t('review.reviewers')}
          </h3>
          <ForgeQueryStatus query={reviewers} />
          {people.size > 0 || reviewers.data?.teams.length ? (
            <ul className="flex flex-wrap gap-x-4 gap-y-2">
              {[...people].map(([username, { state, ...user }]) => (
                <li key={username} className="flex items-center gap-1">
                  <ul>
                    <Reviewer
                      reviewer={{ state, user }}
                      approved={state === 'approved'}
                    />
                  </ul>
                  {canRequestReview &&
                    requested.some(
                      (person) => person.username === username,
                    ) && (
                      <button
                        type="button"
                        className="glass-control rounded px-2 py-1 text-xs"
                        disabled={busy}
                        aria-label={t('forge.removeReviewer', {
                          name: user.name,
                        })}
                        onClick={() =>
                          void actions.requestReviewer(username, false)
                        }
                      >
                        ×
                      </button>
                    )}
                </li>
              ))}
              {reviewers.data?.teams.map((team) => (
                <li className="text-sm" key={team}>
                  {team}
                </li>
              ))}
            </ul>
          ) : (
            reviewers.data && (
              <p className="text-fg-muted text-xs">
                {t('mrMetadata.noReviewers')}
              </p>
            )
          )}
          {canRequestReview && (
            <form
              className="flex flex-wrap gap-1.5"
              onSubmit={(event) => {
                event.preventDefault();
                void actions.requestReviewer();
              }}
            >
              <input
                aria-label={t('forge.reviewerUsername')}
                placeholder={t('forge.reviewerUsername')}
                className="glass-input min-w-0 max-w-full rounded-lg px-2 py-1 text-xs"
                value={actions.usernameDraft}
                disabled={busy}
                onChange={(event) => actions.setUsername(event.target.value)}
              />
              <button
                type="submit"
                className="glass-control min-h-8 rounded-lg px-2 text-xs"
                disabled={busy || !actions.usernameDraft.trim()}
              >
                {t('forge.requestReview')}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  },
);
