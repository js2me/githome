import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { GithubPullActions } from '../../../model/github/pull-request/actions';
import { ForgeQueryStatus } from '../../query-status';

export const GithubManagePullRequest = observer(
  ({ model }: { model: GithubPullActions }) => {
    const {
      reviewers,
      permissions,
      canRequestReview,
      canMerge,
      canChangeState,
      lifecycle,
      mergeMethod,
      mergeMethods,
      busy,
    } = model;
    const lifecycleLabel =
      lifecycle === 'merge'
        ? 'forge.mergePullRequest'
        : lifecycle === 'reopen'
          ? 'forge.reopenPullRequest'
          : 'forge.closePullRequest';
    return (
      <section className="grid min-w-0 gap-2">
        <h2 className="font-semibold text-fg-muted text-sm">
          {t('review.reviewers')}
        </h2>
        <ForgeQueryStatus query={reviewers} />
        {reviewers.data && (
          <ul className="grid gap-1 text-sm">
            {reviewers.data.users.map(({ name, username }) => (
              <li key={username} className="flex flex-wrap items-center gap-2">
                <span>{name}</span>
                {username && canRequestReview && (
                  <button
                    type="button"
                    className="glass-control rounded px-2 py-1"
                    disabled={busy}
                    aria-label={t('forge.removeReviewer', { name })}
                    onClick={() => void model.requestReviewer(username, false)}
                  >
                    ×
                  </button>
                )}
              </li>
            ))}
            {reviewers.data.teams.map((team) => (
              <li key={`team/${team}`}>{team}</li>
            ))}
          </ul>
        )}
        {canRequestReview && (
          <form
            className="flex flex-wrap gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              void model.requestReviewer();
            }}
          >
            <input
              aria-label={t('forge.reviewerUsername')}
              placeholder={t('forge.reviewerUsername')}
              className="glass-input min-w-0 max-w-full rounded px-2 py-1 text-sm"
              value={model.usernameDraft}
              disabled={busy}
              onChange={(event) => model.setUsername(event.target.value)}
            />
            <button
              type="submit"
              className="glass-control rounded px-2 py-1 text-sm"
              disabled={busy || !model.usernameDraft.trim()}
            >
              {t('forge.requestReview')}
            </button>
          </form>
        )}
        <ForgeQueryStatus query={permissions} />
        {lifecycle ? (
          <div className="flex flex-wrap items-center gap-2 border-[var(--glass-border)] border-t pt-3">
            {lifecycle === 'merge' && (
              <select
                aria-label={t('forge.mergeMethod')}
                className="glass-control rounded px-2 py-1 text-sm"
                disabled={busy}
                value={mergeMethod}
                onChange={(event) => {
                  const method = mergeMethods.find(
                    (item) => item === event.target.value,
                  );
                  if (method) model.setMergeMethod(method);
                }}
              >
                {mergeMethods.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              className="glass-primary rounded px-2 py-1 text-sm"
              disabled={busy}
              onClick={() => void model.confirmLifecycle()}
            >
              {t(lifecycleLabel)} · {t('forge.confirm')}
            </button>
            <button
              type="button"
              className="glass-control rounded px-2 py-1 text-sm"
              disabled={busy}
              onClick={() => model.setLifecycle(null)}
            >
              {t('common.cancel')}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {canMerge && (
              <button
                type="button"
                className="glass-primary rounded px-2 py-1 text-sm"
                disabled={busy}
                onClick={() => model.setLifecycle('merge')}
              >
                {t('forge.mergePullRequest')}
              </button>
            )}
            {canChangeState && (
              <button
                type="button"
                className="glass-control rounded px-2 py-1 text-sm"
                disabled={busy}
                onClick={() =>
                  model.setLifecycle(
                    model.state === 'open' ? 'close' : 'reopen',
                  )
                }
              >
                {t(
                  model.state === 'open'
                    ? 'forge.closePullRequest'
                    : 'forge.reopenPullRequest',
                )}
              </button>
            )}
          </div>
        )}
        {model.error && <p role="alert">{model.error}</p>}
      </section>
    );
  },
);
