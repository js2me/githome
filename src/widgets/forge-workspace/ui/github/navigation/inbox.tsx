import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { GithubNavigation } from '../../../model/github/navigation/inbox';
import { ForgeLoadMore } from '../../load-more';
import { ForgeQueryStatus } from '../../query-status';
import { ForgeTabs } from '../../tabs';

export const GithubInbox = observer(
  ({ model }: { model: GithubNavigation }) => (
    <section className="glass-panel grid min-w-0 gap-2 rounded-lg p-3">
      <ForgeTabs
        label={t('forge.pullRequests')}
        tabs={[
          {
            label: t('forge.toReview'),
            active: model.mode === 'review',
            onSelect: () => model.setMode('review'),
          },
          {
            label: t('review.mine'),
            active: model.mode === 'mine',
            onSelect: () => model.setMode('mine'),
          },
        ]}
      />
      <ForgeQueryStatus query={model.account} />
      <ForgeQueryStatus query={model.inbox} />
      {model.inbox.data?.pages.every(({ items }) => !items.length) &&
        !model.inbox.hasNextPage && (
          <p className="text-fg-muted text-sm">
            {t('forge.noMatchingPullRequests')}
          </p>
        )}
      <ul className="divide-y divide-[var(--glass-border)]">
        {model.inbox.data?.pages
          .flatMap(({ items }) => items)
          .map(({ repository, number, title, draft }) => (
            <li key={`${repository}#${number}`}>
              <button
                type="button"
                className="grid w-full gap-1 rounded-lg px-3 py-2 text-left hover:bg-[var(--glass-hover)]"
                onClick={() =>
                  model.parent.openGithubResource(repository, number)
                }
              >
                <span className="font-semibold [overflow-wrap:anywhere]">
                  {title}
                </span>
                <span className="text-fg-muted text-xs">
                  {repository} #{number}
                  {draft && ` · ${t('review.draft')}`}
                </span>
              </button>
            </li>
          ))}
      </ul>
      <ForgeLoadMore query={model.inbox} />
    </section>
  ),
);
