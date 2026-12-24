import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { Reviewer } from '@/widgets/request-review/ui/components/review/reviewer';
import type { GithubReviewModel } from '../../../../model/github/review';
import { ForgeQueryStatus } from '../../query-status';
export const GithubReviewers = ({ model }: { model: GithubReviewModel }) => {
  const actions = derived(() => model.pullActions);
  const requested = derived(() => actions.value.reviewers.data?.users ?? []);
  const people = derived(
    () =>
      new Map<
        string,
        {
          name: string;
          avatar_url?: string | null;
          state: string;
        }
      >(
        requested.value.flatMap((user) =>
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
      ),
  );
  for (const [username, review] of model.reviewerDecisions) {
    const user = review.user;
    if (!user) continue;
    people.value.set(username, {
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
    <div class="mr-review-people">
      <div class="min-w-0 space-y-2">
        <h3 class="font-semibold text-fg-muted text-sm">
          {t('review.reviewers')}
        </h3>
        <ForgeQueryStatus query={actions.value.reviewers} />
        {people.value.size > 0 || actions.value.reviewers.data?.teams.length ? (
          <ul class="flex flex-wrap gap-x-4 gap-y-2">
            {[...people.value].map(([username, { state, ...user }]) => (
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
                {actions.value.canRequestReview &&
                  requested.value.some(
                    (person) => person.username === username,
                  ) && (
                    <button
                      type="button"
                      class="glass-control rounded px-2 py-1 text-xs"
                      disabled={actions.value.busy}
                      aria-label={t('forge.removeReviewer', {
                        name: user.name,
                      })}
                      onClick={() =>
                        void actions.value.requestReviewer(username, false)
                      }
                    >
                      ×
                    </button>
                  )}
              </li>
            ))}
            {actions.value.reviewers.data?.teams.map((team) => (
              <li class="text-sm">{team}</li>
            ))}
          </ul>
        ) : (
          actions.value.reviewers.data && (
            <p class="text-fg-muted text-xs">{t('mrMetadata.noReviewers')}</p>
          )
        )}
        {actions.value.canRequestReview && (
          <form
            class="flex flex-wrap gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              void actions.value.requestReviewer();
            }}
          >
            <input
              aria-label={t('forge.reviewerUsername')}
              placeholder={t('forge.reviewerUsername')}
              class="glass-input min-w-0 max-w-full rounded-lg px-2 py-1 text-xs"
              value={actions.value.usernameDraft}
              disabled={actions.value.busy}
              onInput={(event) => actions.value.setUsername(event.target.value)}
            />
            <button
              type="submit"
              class="glass-control min-h-8 rounded-lg px-2 text-xs"
              disabled={
                actions.value.busy || !actions.value.usernameDraft.trim()
              }
            >
              {t('forge.requestReview')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
