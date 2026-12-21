import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { AnalyticsChartVM } from '../../model/chart';

export const AnalyticsChart = withPropsViewModel(
  AnalyticsChartVM,
  ({ model }) => (
    <div
      ref={model.container}
      className="analytics-chart"
      role="img"
      aria-label={t('analytics.activityChartDescription')}
    />
  ),
);
