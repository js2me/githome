import { getLocale, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { formatNumber } from '../../../model/format';
import type { AnalyticsDashboardVM } from '../../../model/vm';
export const AnalyticsMergeTime = ({
  model,
}: {
  model: AnalyticsDashboardVM;
}) => {
  const hour = derived(
    () =>
      new Intl.NumberFormat(getLocale(), {
        style: 'unit',
        unit: 'hour',
        unitDisplay: 'narrow',
      }),
  );
  const day = derived(
    () =>
      new Intl.NumberFormat(getLocale(), {
        style: 'unit',
        unit: 'day',
        unitDisplay: 'narrow',
      }),
  );
  const labels = derived(() => [
    `< ${hour.value.format(1)}`,
    `${hour.value.format(1)} – ${day.value.format(1)}`,
    day.value.formatRange(1, 3),
    day.value.formatRange(3, 7),
    `≥ ${day.value.format(7)}`,
  ]);
  const max = derived(() => Math.max(1, ...model.summary.histogram));
  return (
    <section class="analytics-panel">
      <div class="analytics-panel-head">
        <div>
          <h3>{t('analytics.mergeTimeDistribution')}</h3>
          <p>{t('analytics.mergeTimeHint')}</p>
        </div>
      </div>
      {model.summary.timed ? (
        <ul
          class="analytics-histogram"
          aria-label={t('analytics.mergeTimeDistribution')}
        >
          {labels.value.map((label, index) => (
            <li>
              <span>{label}</span>
              <span class="analytics-track">
                <i
                  style={{
                    width: `${(model.summary.histogram[index] / max.value) * 100}%`,
                  }}
                />
              </span>
              <strong>{formatNumber(model.summary.histogram[index])}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p class="analytics-empty">{t('analytics.noMergeTimes')}</p>
      )}
    </section>
  );
};
