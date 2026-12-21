import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { AnalyticsDashboardVM } from '../../../model/vm';
import { AnalyticsChart } from '../analytics-chart';

export const AnalyticsActivity = observer(
  ({ model }: { model: AnalyticsDashboardVM }) => (
    <section className="analytics-panel analytics-activity">
      <div className="analytics-panel-head">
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
          className="analytics-segment"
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
      <div className="analytics-legend">
        <span>
          <i className="analytics-line-key" />
          {t('analytics.commits')}
        </span>
        <span>
          <i />
          {t('analytics.mergedRequests')}
        </span>
      </div>
      <AnalyticsChart />
    </section>
  ),
);
