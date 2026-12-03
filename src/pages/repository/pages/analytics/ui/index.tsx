import { Calendar, ChartLine } from '@gravity-ui/icons';
import { withViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { PERIODS } from '../model/dashboard';
import { formatDate, formatNumber, PERIOD_KEYS } from '../model/format';
import { AnalyticsPageVM } from '../model/vm';
import { AnalyticsFilters } from './components/filters';
import { AnalyticsMetrics } from './components/metrics';
import { AnalyticsActivity } from './components/panels/activity';
import { AnalyticsAuthors } from './components/panels/authors';
import { AnalyticsJira } from './components/panels/jira';
import { AnalyticsMergeTime } from './components/panels/merge-time';
import { AnalyticsRequests } from './components/panels/requests';
import './analytics.css';

export const AnalyticsPage = withViewModel(AnalyticsPageVM, ({ model }) => {
  const hasConnection = Boolean(model.globals.stores.settings.activeConnection);

  return (
    <section className="analytics-dashboard">
      <header className="analytics-header">
        <div className="analytics-heading">
          <span className="analytics-heading-icon">
            <ChartLine aria-hidden />
          </span>
          <div>
            <h2>{t('analytics.analytics')}</h2>
            <p>{t('analytics.dashboardHint')}</p>
          </div>
        </div>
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
      </header>

      {!hasConnection && (
        <StatusMessage>
          {t('analytics.connectToGitlabToLoadAnalytics')}
        </StatusMessage>
      )}
      {hasConnection && model.isLoading && !model.hasAnalyticsData && (
        <StatusMessage>
          {t('analytics.loadingRepositoryAnalytics')}
        </StatusMessage>
      )}
      {hasConnection && model.errorMessage && !model.isLoading && (
        <StatusMessage error>{model.errorMessage}</StatusMessage>
      )}

      {hasConnection && model.hasAnalyticsData && (
        <>
          {model.isLoading && (
            <p className="analytics-loading" role="status">
              {t('analytics.loadingRemainingAnalyticsData')}
            </p>
          )}
          <AnalyticsFilters model={model} />
          <AnalyticsMetrics model={model} />
          {!model.rows.length &&
            !model.analytics.commits.length &&
            !model.isLoading && (
              <StatusMessage>{t('analytics.noActivity')}</StatusMessage>
            )}
          <div className="analytics-grid analytics-grid-overview">
            <AnalyticsActivity model={model} />
            <AnalyticsJira model={model} />
          </div>
          <div
            className={
              model.author
                ? 'analytics-grid-details'
                : 'analytics-grid analytics-grid-details'
            }
          >
            {!model.author && <AnalyticsAuthors model={model} />}
            <AnalyticsMergeTime model={model} />
          </div>
          <AnalyticsRequests model={model} />
        </>
      )}
    </section>
  );
});
