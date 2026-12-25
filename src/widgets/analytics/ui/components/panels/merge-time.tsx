import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, For } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { DAY, HISTOGRAM_LIMITS, HOUR } from '../../../model/dashboard';
import { formatNumber } from '../../../model/format';
import { AnalyticsDashboardVM } from '../../../model/vm';

const ranges = [0, ...HISTOGRAM_LIMITS].map((start, index) => ({
  start,
  end: HISTOGRAM_LIMITS[index],
  index,
}));

export const AnalyticsMergeTime = () => {
  const model = useViewModel(AnalyticsDashboardVM);

  const hour = createMemo(
    () =>
      new Intl.NumberFormat(getLocale(), {
        style: 'unit',
        unit: 'hour',
        unitDisplay: 'narrow',
      }),
  );
  const day = createMemo(
    () =>
      new Intl.NumberFormat(getLocale(), {
        style: 'unit',
        unit: 'day',
        unitDisplay: 'narrow',
      }),
  );
  function rangeLabel(start: number, end?: number) {
    if (end === undefined) return `≥ ${day().format(start / DAY)}`;
    if (start === 0) return `< ${hour().format(end / HOUR)}`;
    if (start < DAY)
      return `${hour().format(start / HOUR)} – ${day().format(end / DAY)}`;
    return day().formatRange(start / DAY, end / DAY);
  }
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
          <For each={ranges}>
            {({ start, end, index }) => (
              <li>
                <span>{rangeLabel(start, end)}</span>
                <span class="analytics-track">
                  <i
                    style={{
                      width: `${(model.summary.histogram[index] / Math.max(1, ...model.summary.histogram)) * 100}%`,
                    }}
                  />
                </span>
                <strong>{formatNumber(model.summary.histogram[index])}</strong>
              </li>
            )}
          </For>
        </ul>
      ) : (
        <p class="analytics-empty">{t('analytics.noMergeTimes')}</p>
      )}
    </section>
  );
};
