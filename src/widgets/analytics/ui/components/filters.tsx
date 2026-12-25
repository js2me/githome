import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Funnel, Magnifier } from '@/shared/lib/solid/icons';
import { JIRA_SEGMENTS, type JiraFilter } from '../../model/dashboard';
import { formatNumber } from '../../model/format';
import { AnalyticsDashboardVM } from '../../model/vm';
export const AnalyticsFilters = () => {
  const model = useViewModel(AnalyticsDashboardVM);

  return (
    <section
      class="analytics-panel analytics-filters"
      aria-label={t('analytics.mergeRequestFilters')}
    >
      <div class="analytics-panel-head">
        <div>
          <h3>
            <Funnel aria-hidden="true" /> {t('analytics.mergeRequestFilters')}
          </h3>
          <p>{t('analytics.filtersHint')}</p>
        </div>
        <button
          type="button"
          class="analytics-reset"
          disabled={!model.hasFilters}
          onClick={model.clearFilters}
        >
          {t('analytics.resetFilters')}
        </button>
      </div>
      <div
        class="analytics-fields"
        data-user={model.isUserAnalytics || undefined}
      >
        <label class="analytics-field">
          {t('analytics.search')}
          <span class="analytics-search">
            <Magnifier aria-hidden="true" />
            <input
              class="glass-input"
              type="search"
              placeholder={t(
                model.isUserAnalytics
                  ? 'analytics.userSearchPlaceholder'
                  : 'analytics.searchPlaceholder',
              )}
              value={model.search}
              onInput={(event) => model.setSearch(event.currentTarget.value)}
            />
          </span>
        </label>
        {!model.isUserAnalytics && (
          <label class="analytics-field">
            {t('analytics.author')}
            <select
              class="glass-input"
              value={model.author}
              onChange={(event) => model.setAuthor(event.currentTarget.value)}
            >
              <option value="">{t('analytics.allAuthors')}</option>
              {model.filterOptions.authors.map(({ key, name, username }) => (
                <option value={key}>
                  {name || t('analytics.unnamed')}
                  {username && name !== username ? ` (@${username})` : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        <label class="analytics-field">
          {t('analytics.targetBranch')}
          <select
            class="glass-input"
            value={model.branch}
            onChange={(event) => model.setBranch(event.currentTarget.value)}
          >
            <option value="">{t('analytics.allBranches')}</option>
            {model.filterOptions.branches.map((branch) => (
              <option>{branch}</option>
            ))}
          </select>
        </label>
        <label class="analytics-field">
          {t('analytics.jira')}
          <select
            class="glass-input"
            value={model.jira}
            onChange={(event) =>
              model.setJira(event.currentTarget.value as JiraFilter)
            }
          >
            <option value="all">{t('analytics.anyJira')}</option>
            <For each={JIRA_SEGMENTS}>
              {(key) => (
                <option value={key}>{t(`analytics.${key}Jira`)}</option>
              )}
            </For>
          </select>
        </label>
      </div>
      {model.hasFilters && (
        <p class="analytics-filter-count" aria-live="polite">
          {t('analytics.matchedRequests', {
            shown: formatNumber(model.filteredRows.length),
            total: formatNumber(model.rows.length),
          })}
        </p>
      )}
    </section>
  );
};
