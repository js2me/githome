import { observer } from 'mobx-react-lite';
import { getLocale, t } from '@/shared/lib/i18n';
import { formatNumber } from '../../../model/format';
import type { AnalyticsDashboardVM } from '../../../model/vm';

export const AnalyticsMergeTime = observer(
  ({ model }: { model: AnalyticsDashboardVM }) => {
    const { histogram, timed } = model.summary;
    const hour = new Intl.NumberFormat(getLocale(), {
      style: 'unit',
      unit: 'hour',
      unitDisplay: 'narrow',
    });
    const day = new Intl.NumberFormat(getLocale(), {
      style: 'unit',
      unit: 'day',
      unitDisplay: 'narrow',
    });
    const labels = [
      `< ${hour.format(1)}`,
      `${hour.format(1)} – ${day.format(1)}`,
      day.formatRange(1, 3),
      day.formatRange(3, 7),
      `≥ ${day.format(7)}`,
    ];
    const max = Math.max(1, ...histogram);
    return (
      <section className="analytics-panel">
        <div className="analytics-panel-head">
          <div>
            <h3>{t('analytics.mergeTimeDistribution')}</h3>
            <p>{t('analytics.mergeTimeHint')}</p>
          </div>
        </div>
        {timed ? (
          <ul
            className="analytics-histogram"
            aria-label={t('analytics.mergeTimeDistribution')}
          >
            {labels.map((label, index) => (
              <li key={label}>
                <span>{label}</span>
                <span className="analytics-track">
                  <i style={{ width: `${(histogram[index] / max) * 100}%` }} />
                </span>
                <strong>{formatNumber(histogram[index])}</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p className="analytics-empty">{t('analytics.noMergeTimes')}</p>
        )}
      </section>
    );
  },
);
