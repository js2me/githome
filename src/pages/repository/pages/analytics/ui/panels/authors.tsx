import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar';
import type { AnalyticsPageVM } from '../../model';
import { formatFiles, formatNumber } from '../../model/format';

export const AnalyticsAuthors = observer(
  ({ model }: { model: AnalyticsPageVM }) => {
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
                <button
                  type="button"
                  aria-pressed={model.author === author.key}
                  onClick={() =>
                    model.setAuthor(
                      model.author === author.key ? '' : author.key,
                    )
                  }
                >
                  <span className="analytics-rank-author">
                    <span className="grid shrink-0" aria-hidden="true">
                      <GitlabAvatar
                        avatarUrl={author.avatarUrl}
                        name={author.name || t('analytics.unnamed')}
                        className="size-7 rounded-full object-cover"
                      />
                    </span>
                    <span
                      className="analytics-rank-name"
                      title={
                        author.username ? `@${author.username}` : undefined
                      }
                    >
                      {author.name || t('analytics.unnamed')}
                      {author.username && <small>@{author.username}</small>}
                    </span>
                  </span>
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
