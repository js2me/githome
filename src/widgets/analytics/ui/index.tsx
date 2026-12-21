import { Calendar, ChartColumn } from '@gravity-ui/icons';
import { Link } from 'mobx-route/react';
import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { userProfileHref } from '@/shared/lib/navigation/user-profile';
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
    const connectionId = model.globals.stores.settings.activeId;
    const hasConnection = Boolean(
      model.globals.stores.settings.activeConnection,
    );
    const { user, partialProjects } = model.analytics;
    const profileHref = userProfileHref(connectionId ?? undefined, user);
    const showAuthors = !model.isUserAnalytics && !model.author;

    return (
      <section
        className="analytics-dashboard"
        aria-label={t(
          model.isUserAnalytics
            ? 'analytics.userAnalytics'
            : 'analytics.analytics',
        )}
      >
        {model.isUserAnalytics && (
          <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="flex items-center gap-2 font-semibold text-xl">
              <ChartColumn className="size-5" aria-hidden />
              {t('analytics.userAnalytics')}
            </h1>
            {user && profileHref && (
              <Link
                href={profileHref}
                className="text-fg-link text-sm hover:underline"
              >
                {user.name} (@{user.username})
              </Link>
            )}
          </header>
        )}
        <div className="analytics-period">
          <div
            className="analytics-segment"
            role="group"
            aria-label={t('analytics.period')}
          >
            {PERIODS.map((period) => (
              <button
                type="button"
                key={period}
                title={t(PERIOD_KEYS[period])}
                aria-label={t(PERIOD_KEYS[period])}
                aria-pressed={model.period === period}
                onClick={() => model.setPeriod(period)}
              >
                {t('analytics.daysShort', { days: formatNumber(period) })}
              </button>
            ))}
          </div>
          <span>
            <Calendar aria-hidden />
            {formatDate(model.range.start.getTime(), true)} –{' '}
            {formatDate(Date.parse(model.range.until), true)} · UTC
          </span>
        </div>

        {!hasConnection && (
          <StatusMessage>
            {t('analytics.connectToGitlabToLoadAnalytics')}
          </StatusMessage>
        )}
        {hasConnection && model.isLoading && !model.hasAnalyticsData && (
          <StatusMessage>
            {t(
              model.isUserAnalytics
                ? 'analytics.loadingUserAnalytics'
                : 'analytics.loadingRepositoryAnalytics',
            )}
          </StatusMessage>
        )}
        {hasConnection && model.errorMessage && !model.isLoading && (
          <StatusMessage error>
            {model.errorMessage}{' '}
            <button type="button" className="underline" onClick={model.retry}>
              {t('common.retry')}
            </button>
          </StatusMessage>
        )}

        {hasConnection && model.hasAnalyticsData && (
          <>
            {model.isLoading && (
              <p className="analytics-loading" role="status">
                {t('analytics.loadingRemainingAnalyticsData')}
              </p>
            )}
            {model.isUserAnalytics && partialProjects && (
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
            <div className="analytics-grid analytics-grid-overview">
              <AnalyticsActivity model={model} />
              <AnalyticsJira model={model} />
            </div>
            <div
              className={
                showAuthors
                  ? 'analytics-grid analytics-grid-details'
                  : 'analytics-grid-details'
              }
            >
              {showAuthors && <AnalyticsAuthors model={model} />}
              <AnalyticsMergeTime model={model} />
            </div>
            <AnalyticsRequests model={model} />
          </>
        )}
      </section>
    );
  },
);
