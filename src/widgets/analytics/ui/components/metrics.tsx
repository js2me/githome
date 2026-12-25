import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { type MessageKey, t } from '@/shared/lib/i18n';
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
import { AnalyticsDashboardVM } from '../../model/vm';

const metrics: {
  label: MessageKey;
  icon: typeof CodeCommit;
  tone: string;
  value: (model: AnalyticsDashboardVM) => string;
  hint: (model: AnalyticsDashboardVM) => string;
}[] = [
  {
    label: 'analytics.commits',
    value: (model) => formatNumber(model.analytics.commits.length),
    hint: (model) =>
      model.isUserAnalytics
        ? t('analytics.defaultBranches')
        : model.payload.project?.default_branch || t('analytics.defaultBranch'),
    icon: CodeCommit,
    tone: 'purple',
  },
  {
    label: 'analytics.mergedRequests',
    value: (model) => formatNumber(model.filteredRows.length),
    hint: () => t('analytics.mergedInRange'),
    icon: Persons,
    tone: 'mint',
  },
  {
    label: 'analytics.jiraCoverage',
    value: (model) =>
      formatPercent(model.summary.linked, model.filteredRows.length),
    hint: (model) =>
      t('analytics.jiraRatio', {
        linked: formatNumber(model.summary.linked),
        total: formatNumber(model.filteredRows.length),
      }),
    icon: Link,
    tone: 'blue',
  },
  {
    label: 'analytics.medianMergeTime',
    value: (model) => formatDuration(model.summary.median),
    hint: (model) =>
      t('analytics.timedRequests', {
        timed: formatNumber(model.summary.timed),
        total: formatNumber(model.filteredRows.length),
      }),
    icon: Clock,
    tone: 'amber',
  },
  {
    label: 'analytics.changedFiles',
    value: (model) =>
      formatFiles(
        model.summary.countedFiles || !model.filteredRows.length
          ? model.summary.files
          : null,
        model.summary.countedFiles < model.filteredRows.length ||
          model.summary.filesCapped,
      ),
    hint: (model) =>
      t('analytics.filesMeasured', {
        measured: formatNumber(model.summary.countedFiles),
        total: formatNumber(model.filteredRows.length),
      }),
    icon: Files,
    tone: 'pink',
  },
];

export const AnalyticsMetrics = () => {
  const model = useViewModel(AnalyticsDashboardVM);

  return (
    <dl class="analytics-metrics">
      <For each={metrics}>
        {({ label, value, hint, icon: Icon, tone }) => (
          <div class="analytics-panel analytics-metric" data-tone={tone}>
            <dt>
              <span class="analytics-metric-icon">
                <Icon aria-hidden="true" />
              </span>
              {t(label)}
            </dt>
            <dd>
              <strong class="analytics-metric-value">{value(model)}</strong>
              <span class="analytics-metric-hint" title={hint(model)}>
                {hint(model)}
              </span>
            </dd>
          </div>
        )}
      </For>
    </dl>
  );
};
