import { createMemo } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Reviewer } from '@/widgets/request-review/ui/components/review/reviewer';
import type { GithubReviewModel } from '../../../../model/github/review';
import { ForgeQueryStatus } from '../../query-status';
export const GithubReviewers = ({ model }: { model: GithubReviewModel }) => {
  const actions = model.pullActions;
  const requested = () => actions.reviewers.data?.users ?? [];
  const people = createMemo(() => {
    const byUsername = new Map<
      string,
      { name: string; avatar_url?: string | null; state: string }
    >();
    for (const user of requested()) {
      if (user.username)
        byUsername.set(user.username, {
          name: user.name,
          avatar_url: user.avatarUrl,
          state: 'unreviewed',
        });
    }
    for (const [username, review] of model.reviewerDecisions) {
      const user = review.user;
      if (!user) continue;
      byUsername.set(username, {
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
    return byUsername;
  });
  return (
    <div class="mr-review-people">
      <div class="min-w-0 space-y-2">
        <h3 class="font-semibold text-fg-muted text-sm">
          {t('review.reviewers')}
        </h3>
        <ForgeQueryStatus query={actions.reviewers} />
        {people().size > 0 || actions.reviewers.data?.teams.length ? (
          <ul class="flex flex-wrap gap-x-4 gap-y-2">
            {[...people()].map(([username, { state, ...user }]) => (
              <li class="flex items-center gap-1">
                <ul>
                  <Reviewer
                    reviewer={{
                      state,
                      user,
                    }}
                    approved={state === 'approved'}
                  />
                </ul>
                {actions.canRequestReview &&
                  requested().some(
                    (person) => person.username === username,
                  ) && (
                    <button
                      type="button"
                      class="glass-control rounded px-2 py-1 text-xs"
                      disabled={actions.busy}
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
            {actions.reviewers.data?.teams.map((team) => (
              <li class="text-sm">{team}</li>
            ))}
          </ul>
        ) : (
          actions.reviewers.data && (
            <p class="text-fg-muted text-xs">{t('mrMetadata.noReviewers')}</p>
          )
        )}
        {actions.canRequestReview && (
          <form
            class="flex flex-wrap gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              void actions.requestReviewer();
            }}
          >
            <input
              aria-label={t('forge.reviewerUsername')}
              placeholder={t('forge.reviewerUsername')}
              class="glass-input min-w-0 max-w-full rounded-lg px-2 py-1 text-xs"
              value={actions.usernameDraft}
              disabled={actions.busy}
              onInput={(event) => actions.setUsername(event.target.value)}
            />
            <button
              type="submit"
              class="glass-control min-h-8 rounded-lg px-2 text-xs"
              disabled={actions.busy || !actions.usernameDraft.trim()}
            >
              {t('forge.requestReview')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
