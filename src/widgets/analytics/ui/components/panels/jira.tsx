import { useViewModel } from 'mobx-view-model-solid';
import { For, type JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { JIRA_SEGMENTS } from '../../../model/dashboard';
import { formatNumber, formatPercent } from '../../../model/format';
import { AnalyticsDashboardVM } from '../../../model/vm';
export const AnalyticsJira = () => {
  const model = useViewModel(AnalyticsDashboardVM);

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
        <For each={JIRA_SEGMENTS}>
          {(key) => (
            <button
              type="button"
              disabled={!model.jiraCoverage.total && model.jira !== key}
              aria-pressed={model.jira === key}
              onClick={() => model.setJira(model.jira === key ? 'all' : key)}
            >
              <i data-linked={key === 'with'} />
              <span>{t(`analytics.${key}Jira`)}</span>
              <strong>
                {formatNumber(
                  key === 'with'
                    ? model.jiraCoverage.linked
                    : model.jiraCoverage.total - model.jiraCoverage.linked,
                )}
              </strong>
            </button>
          )}
        </For>
      </div>
    </section>
  );
};
