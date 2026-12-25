import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { AnalyticsDashboardVM } from '../../../model/vm';
import { AnalyticsChart } from '../analytics-chart';
export const AnalyticsActivity = () => {
  const model = useViewModel(AnalyticsDashboardVM);

  return (
    <section class="analytics-panel analytics-activity">
      <div class="analytics-panel-head">
        <div>
          <h3>{t('analytics.activityOverTime')}</h3>
          <p>
            {t(
              model.isUserAnalytics
                ? 'analytics.userActivityHint'
                : 'analytics.activityHint',
            )}
          </p>
        </div>
        <div
          class="analytics-segment"
          role="group"
          aria-label={t('analytics.groupBy')}
        >
          <button
            type="button"
            aria-pressed={model.activityGrouping === 'day'}
            onClick={() => model.setGrouping('day')}
          >
            {t('analytics.byDay')}
          </button>
          <button
            type="button"
            aria-pressed={model.activityGrouping === 'week'}
            onClick={() => model.setGrouping('week')}
          >
            {t('analytics.byWeek')}
          </button>
        </div>
      </div>
      <div class="analytics-legend">
        <span>
          <i class="analytics-line-key" />
          {t('analytics.commits')}
        </span>
        <span>
          <i />
          {t('analytics.mergedRequests')}
        </span>
      </div>
      <AnalyticsChart />
    </section>
  );
};
