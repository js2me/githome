import type { JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { formatNumber, formatPercent } from '../../../model/format';
import type { AnalyticsDashboardVM } from '../../../model/vm';
export const AnalyticsJira = ({ model }: { model: AnalyticsDashboardVM }) => {
  const segments = derived(
    () =>
      [
        {
          key: 'with',
          title: t('analytics.withJira'),
          count: model.jiraCoverage.linked,
        },
        {
          key: 'without',
          title: t('analytics.withoutJira'),
          count: model.jiraCoverage.total - model.jiraCoverage.linked,
        },
      ] as const,
  );
  return (
    <section class="analytics-panel analytics-jira">
      <div class="analytics-panel-head">
        <div>
          <h3>{t('analytics.jiraCoverage')}</h3>
          <p>{t('analytics.jiraHint')}</p>
        </div>
      </div>
      <div
        class="analytics-donut"
        style={
          {
            '--analytics-share': `${model.jiraCoverage.total ? (model.jiraCoverage.linked / model.jiraCoverage.total) * 100 : 0}%`,
          } as JSX.CSSProperties
        }
      >
        <div>
          <strong>
            {formatPercent(model.jiraCoverage.linked, model.jiraCoverage.total)}
          </strong>
          <span>{t('analytics.withJira')}</span>
        </div>
      </div>
      <div class="analytics-jira-legend">
        {segments.value.map(({ key, title, count }) => (
          <button
            type="button"
            disabled={!model.jiraCoverage.total && model.jira !== key}
            aria-pressed={model.jira === key}
            onClick={() => model.setJira(model.jira === key ? 'all' : key)}
          >
            <i data-linked={key === 'with'} />
            <span>{title}</span>
            <strong>{formatNumber(count)}</strong>
          </button>
        ))}
      </div>
    </section>
  );
};
