import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import {
  Clock,
  CodeCommit,
  Files,
  Link,
  Persons,
} from '@/shared/lib/solid/icons';
import {
  formatDuration,
  formatFiles,
  formatNumber,
  formatPercent,
} from '../../model/format';
import type { AnalyticsDashboardVM } from '../../model/vm';
export const AnalyticsMetrics = ({
  model,
}: {
  model: AnalyticsDashboardVM;
}) => {
  const total = derived(() => model.filteredRows.length);
  const branch = derived(() => model.payload.project?.default_branch);
  const partialFiles = derived(
    () => model.summary.countedFiles < total.value || model.summary.filesCapped,
  );
  const metrics = derived(() => [
    {
      label: t('analytics.commits'),
      value: formatNumber(model.analytics.commits.length),
      hint: model.isUserAnalytics
        ? t('analytics.defaultBranches')
        : branch.value || t('analytics.defaultBranch'),
      icon: CodeCommit,
      tone: 'purple',
    },
    {
      label: t('analytics.mergedRequests'),
      value: formatNumber(total.value),
      hint: t('analytics.mergedInRange'),
      icon: Persons,
      tone: 'mint',
    },
    {
      label: t('analytics.jiraCoverage'),
      value: formatPercent(model.summary.linked, total.value),
      hint: t('analytics.jiraRatio', {
        linked: formatNumber(model.summary.linked),
        total: formatNumber(total.value),
      }),
      icon: Link,
      tone: 'blue',
    },
    {
      label: t('analytics.medianMergeTime'),
      value: formatDuration(model.summary.median),
      hint: t('analytics.timedRequests', {
        timed: formatNumber(model.summary.timed),
        total: formatNumber(total.value),
      }),
      icon: Clock,
      tone: 'amber',
    },
    {
      label: t('analytics.changedFiles'),
      value: formatFiles(
        model.summary.countedFiles || !total.value ? model.summary.files : null,
        partialFiles.value,
      ),
      hint: t('analytics.filesMeasured', {
        measured: formatNumber(model.summary.countedFiles),
        total: formatNumber(total.value),
      }),
      icon: Files,
      tone: 'pink',
    },
  ]);
  return (
    <dl class="analytics-metrics">
      {metrics.value.map(({ label, value, hint, icon: Icon, tone }) => (
        <div class="analytics-panel analytics-metric" data-tone={tone}>
          <dt>
            <span class="analytics-metric-icon">
              <Icon aria-hidden="true" />
            </span>
            {label}
          </dt>
          <dd>
            <strong class="analytics-metric-value">{value}</strong>
            <span class="analytics-metric-hint" title={hint}>
              {hint}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
};
