import { observer } from 'mobx-react-lite';
import { getLocale, t } from '@/shared/lib/i18n';
import type {
  PipelineDetailsDialogVM,
  PipelineDetailsTab,
} from '../../../model/details-dialog';

export const PipelineDetailsTabs = observer(
  ({ model, id }: { model: PipelineDetailsDialogVM; id: string }) => {
    const format = new Intl.NumberFormat(getLocale());
    const tabs: { key: PipelineDetailsTab; label: string; count?: number }[] = [
      { key: 'pipeline', label: t('pipelines.pipeline2') },
      { key: 'jobs', label: t('pipelines.jobs'), count: model.jobsCount },
      ...(model.failedJobs.length || model.tab === 'failed'
        ? [
            {
              key: 'failed' as const,
              label: t('pipelines.failedJobs'),
              count: model.failedJobs.length,
            },
          ]
        : []),
      {
        key: 'tests',
        label: t('pipelines.tests'),
        count: model.testReportSummary.data?.total.count,
      },
    ];
    return (
      <div
        className="pipeline-details-tabs"
        role="tablist"
        aria-label={t('pipelines.pipeline2')}
      >
        {tabs.map(({ key, label, count }, index) => (
          <button
            key={key}
            id={`${id}-${key}`}
            type="button"
            role="tab"
            aria-selected={model.tab === key}
            aria-controls={`${id}-panel`}
            tabIndex={model.tab === key ? 0 : -1}
            onClick={() => model.selectTab(key)}
            onKeyDown={(event) => {
              const length = tabs.length;
              const next =
                event.key === 'ArrowRight'
                  ? (index + 1) % length
                  : event.key === 'ArrowLeft'
                    ? (index + length - 1) % length
                    : event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? length - 1
                        : null;
              if (next == null) return;
              event.preventDefault();
              const tab = tabs[next].key;
              model.selectTab(tab);
              document.getElementById(`${id}-${tab}`)?.focus();
            }}
          >
            {label}
            {count != null && <span>{format.format(count)}</span>}
          </button>
        ))}
      </div>
    );
  },
);
