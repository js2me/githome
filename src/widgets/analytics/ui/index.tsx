import { withPropsViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { userProfileHref } from '@/shared/lib/navigation/user-profile';
import { Calendar, ChartColumn } from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { PERIODS } from '../model/dashboard';
import { formatDate, formatNumber, PERIOD_KEYS } from '../model/format';
import { AnalyticsDashboardVM } from '../model/vm';
import { AnalyticsFilters } from './components/filters';
import { AnalyticsMetrics } from './components/metrics';
import { AnalyticsActivity } from './components/panels/activity';
import { AnalyticsAuthors } from './components/panels/authors';
import { AnalyticsJira } from './components/panels/jira';
import { AnalyticsMergeTime } from './components/panels/merge-time';
import { AnalyticsRequests } from './components/panels/requests';
import './analytics.css';
export const AnalyticsDashboard = withPropsViewModel(
  AnalyticsDashboardVM,
  ({ model }) => {
    const hasConnection = () =>
      Boolean(model.globals.stores.settings.activeConnection);
    const showAuthors = () => !model.isUserAnalytics && !model.author;
    return (
      <section
        class="analytics-dashboard"
        aria-label={t(
          model.isUserAnalytics
            ? 'analytics.userAnalytics'
            : 'analytics.analytics',
        )}
      >
        {model.isUserAnalytics && (
          <header class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 class="flex items-center gap-2 font-semibold text-xl">
              <ChartColumn className="size-5" aria-hidden="true" />
              {t('analytics.userAnalytics')}
            </h1>
            <Show
              when={userProfileHref(
                model.globals.stores.settings.activeId ?? undefined,
                model.analytics.user,
              )}
            >
              {(href) => (
                <Link
                  href={href()}
                  className="text-fg-link text-sm hover:underline"
                >
                  {model.analytics.user?.name} (@
                  {model.analytics.user?.username})
                </Link>
              )}
            </Show>
          </header>
        )}
        <div class="analytics-period">
          <div
            class="analytics-segment"
            role="group"
            aria-label={t('analytics.period')}
          >
            <For each={PERIODS}>
              {(period) => (
                <button
                  type="button"
                  title={t(PERIOD_KEYS[period])}
                  aria-label={t(PERIOD_KEYS[period])}
                  aria-pressed={model.period === period}
                  onClick={() => model.setPeriod(period)}
                >
                  {t('analytics.daysShort', {
                    days: formatNumber(period),
                  })}
                </button>
              )}
            </For>
          </div>
          <span>
            <Calendar aria-hidden="true" />
            {formatDate(model.range.start.getTime(), true)} –{' '}
            {formatDate(Date.parse(model.range.until), true)} · UTC
          </span>
        </div>

        {!hasConnection() && (
          <StatusMessage>
            {t('analytics.connectToGitlabToLoadAnalytics')}
          </StatusMessage>
        )}
        {hasConnection() && model.isLoading && !model.hasAnalyticsData && (
          <StatusMessage>
            {t(
              model.isUserAnalytics
                ? 'analytics.loadingUserAnalytics'
                : 'analytics.loadingRepositoryAnalytics',
            )}
          </StatusMessage>
        )}
        {hasConnection() && model.errorMessage && !model.isLoading && (
          <StatusMessage error>
            {model.errorMessage}{' '}
            <button type="button" class="underline" onClick={model.retry}>
              {t('common.retry')}
            </button>
          </StatusMessage>
        )}

        {hasConnection() && model.hasAnalyticsData && (
          <>
            {model.isLoading && (
              <p class="analytics-loading" role="status">
                {t('analytics.loadingRemainingAnalyticsData')}
              </p>
            )}
            {model.isUserAnalytics && model.analytics.partialProjects && (
              <StatusMessage>
                {t('analytics.someProjectsUnavailable')}
              </StatusMessage>
            )}
            <AnalyticsFilters model={model} />
            <AnalyticsMetrics model={model} />
            {!model.rows.length &&
              !model.analytics.commits.length &&
              !model.isLoading && (
                <StatusMessage>
                  {t(
                    model.isUserAnalytics
                      ? 'analytics.noUserActivity'
                      : 'analytics.noActivity',
                  )}
                </StatusMessage>
              )}
            <div class="analytics-grid analytics-grid-overview">
              <AnalyticsActivity model={model} />
              <AnalyticsJira model={model} />
            </div>
            <div
              class={
                showAuthors()
                  ? 'analytics-grid analytics-grid-details'
                  : 'analytics-grid-details'
              }
            >
              {showAuthors() && <AnalyticsAuthors model={model} />}
              <AnalyticsMergeTime model={model} />
            </div>
            <AnalyticsRequests model={model} />
          </>
        )}
      </section>
    );
  },
);
