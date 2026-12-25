import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { AnalyticsChartVM } from '../../model/chart';
export const AnalyticsChart = withPropsViewModel(
  AnalyticsChartVM,
  ({ model }) => {
    return (
      <div
        ref={(element) => bindElement(element, () => model.container)}
        class="analytics-chart"
        role="img"
        aria-label={t('analytics.activityChartDescription')}
      />
    );
  },
);
