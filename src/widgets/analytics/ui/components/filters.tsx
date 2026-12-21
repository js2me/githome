import { Funnel, Magnifier } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { JiraFilter } from '../../model/dashboard';
import { formatNumber } from '../../model/format';
import type { AnalyticsDashboardVM } from '../../model/vm';

export const AnalyticsFilters = observer(
  ({ model }: { model: AnalyticsDashboardVM }) => (
    <section
      className="analytics-panel analytics-filters"
      aria-label={t('analytics.mergeRequestFilters')}
    >
      <div className="analytics-panel-head">
        <div>
          <h3>
            <Funnel aria-hidden /> {t('analytics.mergeRequestFilters')}
          </h3>
          <p>{t('analytics.filtersHint')}</p>
        </div>
        <button
          type="button"
          className="analytics-reset"
          disabled={!model.hasFilters}
          onClick={model.clearFilters}
        >
          {t('analytics.resetFilters')}
        </button>
      </div>
      <div
        className="analytics-fields"
        data-user={model.isUserAnalytics || undefined}
      >
        <label className="analytics-field">
          {t('analytics.search')}
          <span className="analytics-search">
            <Magnifier aria-hidden />
            <input
              className="glass-input"
              type="search"
              placeholder={t(
                model.isUserAnalytics
                  ? 'analytics.userSearchPlaceholder'
                  : 'analytics.searchPlaceholder',
              )}
              value={model.search}
              onChange={(event) => model.setSearch(event.currentTarget.value)}
            />
          </span>
        </label>
        {!model.isUserAnalytics && (
          <label className="analytics-field">
            {t('analytics.author')}
            <select
              className="glass-input"
              value={model.author}
              onChange={(event) => model.setAuthor(event.currentTarget.value)}
            >
              <option value="">{t('analytics.allAuthors')}</option>
              {model.filterOptions.authors.map(({ key, name, username }) => (
                <option key={key} value={key}>
                  {name || t('analytics.unnamed')}
                  {username && name !== username ? ` (@${username})` : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="analytics-field">
          {t('analytics.targetBranch')}
          <select
            className="glass-input"
            value={model.branch}
            onChange={(event) => model.setBranch(event.currentTarget.value)}
          >
            <option value="">{t('analytics.allBranches')}</option>
            {model.filterOptions.branches.map((branch) => (
              <option key={branch}>{branch}</option>
            ))}
          </select>
        </label>
        <label className="analytics-field">
          {t('analytics.jira')}
          <select
            className="glass-input"
            value={model.jira}
            onChange={(event) =>
              model.setJira(event.currentTarget.value as JiraFilter)
            }
          >
            <option value="all">{t('analytics.anyJira')}</option>
            <option value="with">{t('analytics.withJira')}</option>
            <option value="without">{t('analytics.withoutJira')}</option>
          </select>
        </label>
      </div>
      {model.hasFilters && (
        <p className="analytics-filter-count" aria-live="polite">
          {t('analytics.matchedRequests', {
            shown: formatNumber(model.filteredRows.length),
            total: formatNumber(model.rows.length),
          })}
        </p>
      )}
    </section>
  ),
);
