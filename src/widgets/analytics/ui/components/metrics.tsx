import { Clock, CodeCommit, Files, Link, Persons } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import {
  formatDuration,
  formatFiles,
  formatNumber,
  formatPercent,
} from '../../model/format';
import type { AnalyticsDashboardVM } from '../../model/vm';

export const AnalyticsMetrics = observer(
  ({ model }: { model: AnalyticsDashboardVM }) => {
    const { linked, files, filesCapped, countedFiles, median, timed } =
      model.summary;
    const total = model.filteredRows.length;
    const branch = model.payload.project?.default_branch;
    const partialFiles = countedFiles < total || filesCapped;
    const metrics = [
      {
        label: t('analytics.commits'),
        value: formatNumber(model.analytics.commits.length),
        hint: model.isUserAnalytics
          ? t('analytics.defaultBranches')
          : branch || t('analytics.defaultBranch'),
        icon: CodeCommit,
        tone: 'purple',
      },
      {
        label: t('analytics.mergedRequests'),
        value: formatNumber(total),
        hint: t('analytics.mergedInRange'),
        icon: Persons,
        tone: 'mint',
      },
      {
        label: t('analytics.jiraCoverage'),
        value: formatPercent(linked, total),
        hint: t('analytics.jiraRatio', {
          linked: formatNumber(linked),
          total: formatNumber(total),
        }),
        icon: Link,
        tone: 'blue',
      },
      {
        label: t('analytics.medianMergeTime'),
        value: formatDuration(median),
        hint: t('analytics.timedRequests', {
          timed: formatNumber(timed),
          total: formatNumber(total),
        }),
        icon: Clock,
        tone: 'amber',
      },
      {
        label: t('analytics.changedFiles'),
        value: formatFiles(countedFiles || !total ? files : null, partialFiles),
        hint: t('analytics.filesMeasured', {
          measured: formatNumber(countedFiles),
          total: formatNumber(total),
        }),
        icon: Files,
        tone: 'pink',
      },
    ];
    return (
      <dl className="analytics-metrics">
        {metrics.map(({ label, value, hint, icon: Icon, tone }) => (
          <div
            className="analytics-panel analytics-metric"
            data-tone={tone}
            key={tone}
          >
            <dt>
              <span className="analytics-metric-icon">
                <Icon aria-hidden />
              </span>
              {label}
            </dt>
            <dd>
              <strong className="analytics-metric-value">{value}</strong>
              <span className="analytics-metric-hint" title={hint}>
                {hint}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    );
  },
);
