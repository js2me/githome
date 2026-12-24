import { For } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import type {
  PipelineDetailsDialogVM,
  PipelineDetailsTab,
} from '../../../model/details-dialog';
export const PipelineDetailsTabs = (_props: {
  model: PipelineDetailsDialogVM;
  id: string;
}) => {
  const model = _props.model;
  const format = derived(() => new Intl.NumberFormat(getLocale()));
  const tabs = derived<PipelineDetailsTab[]>(() => [
    'pipeline',
    'jobs',
    ...(model.failedJobs.length || model.tab === 'failed'
      ? ['failed' as const]
      : []),
    'tests',
  ]);
  const labels = {
    pipeline: 'pipelines.pipeline2',
    jobs: 'pipelines.jobs',
    failed: 'pipelines.failedJobs',
    tests: 'pipelines.tests',
  } as const;
  const count = (key: PipelineDetailsTab) => {
    if (key === 'jobs') return model.jobsCount;
    if (key === 'failed') return model.failedJobs.length;
    if (key === 'tests') return model.testReportSummary.data?.total.count;
  };
  return (
    <div
      class="pipeline-details-tabs"
      role="tablist"
      aria-label={t('pipelines.pipeline2')}
    >
      <For each={tabs.value}>
        {(key, index) => (
          <button
            id={`${_props.id}-${key}`}
            type="button"
            role="tab"
            aria-selected={model.tab === key}
            aria-controls={`${_props.id}-panel`}
            tabIndex={model.tab === key ? 0 : -1}
            onClick={() => model.selectTab(key)}
            onKeyDown={(event) => {
              const length = tabs.value.length;
              const next =
                event.key === 'ArrowRight'
                  ? (index() + 1) % length
                  : event.key === 'ArrowLeft'
                    ? (index() + length - 1) % length
                    : event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? length - 1
                        : null;
              if (next == null) return;
              event.preventDefault();
              const tab = tabs.value[next];
              model.selectTab(tab);
              document.getElementById(`${_props.id}-${tab}`)?.focus();
            }}
          >
            {t(labels[key])}
            {count(key) != null && (
              <span>{format.value.format(count(key)!)}</span>
            )}
          </button>
        )}
      </For>
    </div>
  );
};
