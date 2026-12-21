import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { formatFiles, formatNumber } from '../../../model/format';
import type { AnalyticsDashboardVM } from '../../../model/vm';

export const AnalyticsAuthors = observer(
  ({ model }: { model: AnalyticsDashboardVM }) => {
    const { authorStats: authors, authorMetric: metric } = model;
    const max = authors[0]?.[metric] || 1;
    return (
      <section className="analytics-panel">
        <div className="analytics-panel-head">
          <div>
            <h3>{t('analytics.topAuthors')}</h3>
            <p>
              {t(
                metric === 'files'
                  ? 'analytics.fileChangesInRequestsMergedDuringThis'
                  : 'analytics.authorsHint',
              )}
            </p>
          </div>
          <div
            className="analytics-segment"
            role="group"
            aria-label={t('analytics.authorMetric')}
          >
            <button
              type="button"
              aria-pressed={metric === 'count'}
              onClick={() => model.setAuthorMetric('count')}
            >
              MR
            </button>
            <button
              type="button"
              aria-pressed={metric === 'files'}
              onClick={() => model.setAuthorMetric('files')}
            >
              {t('analytics.files')}
            </button>
          </div>
        </div>
        {authors.length ? (
          <ol className="analytics-rank">
            {authors.map((author) => (
              <li key={author.key}>
                <GitlabUserPopover
                  user={author}
                  className="analytics-rank-author px-2 [&:is(button)]:text-fg-link"
                  title={author.username ? `@${author.username}` : undefined}
                >
                  <span className="grid shrink-0" aria-hidden="true">
                    <GitlabAvatar
                      avatarUrl={author.avatarUrl}
                      name={author.name || t('analytics.unnamed')}
                      className="size-7 rounded-full object-cover"
                    />
                  </span>
                  <span className="analytics-rank-name">
                    {author.name || t('analytics.unnamed')}
                    {author.username && <small>@{author.username}</small>}
                  </span>
                </GitlabUserPopover>
                <button
                  type="button"
                  className="analytics-rank-metric"
                  aria-label={`${t('analytics.author')}: ${author.name || t('analytics.unnamed')}`}
                  onClick={() => model.setAuthor(author.key)}
                >
                  <span className="analytics-track">
                    <i style={{ width: `${(author[metric] / max) * 100}%` }} />
                  </span>
                  <strong>
                    {metric === 'files'
                      ? formatFiles(
                          author.countedFiles ? author.files : null,
                          author.filesCapped ||
                            author.countedFiles < author.count,
                        )
                      : formatNumber(author.count)}
                  </strong>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="analytics-empty">{t('analytics.noMatchedRequests')}</p>
        )}
      </section>
    );
  },
);
