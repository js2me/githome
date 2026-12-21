import { observer } from 'mobx-react-lite';
import type { CSSProperties } from 'react';
import { t } from '@/shared/lib/i18n';
import { formatNumber, formatPercent } from '../../../model/format';
import type { AnalyticsDashboardVM } from '../../../model/vm';

export const AnalyticsJira = observer(
  ({ model }: { model: AnalyticsDashboardVM }) => {
    const { linked, total } = model.jiraCoverage;
    const segments = [
      { key: 'with', title: t('analytics.withJira'), count: linked },
      {
        key: 'without',
        title: t('analytics.withoutJira'),
        count: total - linked,
      },
    ] as const;
    return (
      <section className="analytics-panel analytics-jira">
        <div className="analytics-panel-head">
          <div>
            <h3>{t('analytics.jiraCoverage')}</h3>
            <p>{t('analytics.jiraHint')}</p>
          </div>
        </div>
        <div
          className="analytics-donut"
          style={
            {
              '--analytics-share': `${total ? (linked / total) * 100 : 0}%`,
            } as CSSProperties
          }
        >
          <div>
            <strong>{formatPercent(linked, total)}</strong>
            <span>{t('analytics.withJira')}</span>
          </div>
        </div>
        <div className="analytics-jira-legend">
          {segments.map(({ key, title, count }) => (
            <button
              key={key}
              type="button"
              disabled={!total && model.jira !== key}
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
  },
);
