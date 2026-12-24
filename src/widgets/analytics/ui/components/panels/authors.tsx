import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { formatFiles, formatNumber } from '../../../model/format';
import type { AnalyticsDashboardVM } from '../../../model/vm';
export const AnalyticsAuthors = ({
  model,
}: {
  model: AnalyticsDashboardVM;
}) => {
  const max = derived(() => model.authorStats[0]?.[model.authorMetric] || 1);
  return (
    <section class="analytics-panel">
      <div class="analytics-panel-head">
        <div>
          <h3>{t('analytics.topAuthors')}</h3>
          <p>
            {t(
              model.authorMetric === 'files'
                ? 'analytics.fileChangesInRequestsMergedDuringThis'
                : 'analytics.authorsHint',
            )}
          </p>
        </div>
        <div
          class="analytics-segment"
          role="group"
          aria-label={t('analytics.authorMetric')}
        >
          <button
            type="button"
            aria-pressed={model.authorMetric === 'count'}
            onClick={() => model.setAuthorMetric('count')}
          >
            MR
          </button>
          <button
            type="button"
            aria-pressed={model.authorMetric === 'files'}
            onClick={() => model.setAuthorMetric('files')}
          >
            {t('analytics.files')}
          </button>
        </div>
      </div>
      {model.authorStats.length ? (
        <ol class="analytics-rank">
          {model.authorStats.map((author) => (
            <li>
              <GitlabUserPopover
                user={author}
                className="analytics-rank-author px-2 [&:is(button)]:text-fg-link"
                title={author.username ? `@${author.username}` : undefined}
              >
                <span class="grid shrink-0" aria-hidden="true">
                  <GitlabAvatar
                    avatarUrl={author.avatarUrl}
                    name={author.name || t('analytics.unnamed')}
                    className="size-7 rounded-full object-cover"
                  />
                </span>
                <span class="analytics-rank-name">
                  {author.name || t('analytics.unnamed')}
                  {author.username && <small>@{author.username}</small>}
                </span>
              </GitlabUserPopover>
              <button
                type="button"
                class="analytics-rank-metric"
                aria-label={`${t('analytics.author')}: ${author.name || t('analytics.unnamed')}`}
                onClick={() => model.setAuthor(author.key)}
              >
                <span class="analytics-track">
                  <i
                    style={{
                      width: `${(author[model.authorMetric] / max.value) * 100}%`,
                    }}
                  />
                </span>
                <strong>
                  {model.authorMetric === 'files'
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
        <p class="analytics-empty">{t('analytics.noMatchedRequests')}</p>
      )}
    </section>
  );
};
