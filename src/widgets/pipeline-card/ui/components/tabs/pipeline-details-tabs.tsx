import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, For } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import {
  PipelineDetailsDialogVM,
  type PipelineDetailsTab,
} from '../../../model/details-dialog';
export const PipelineDetailsTabs = (props: { id: string }) => {
  const model = useViewModel(PipelineDetailsDialogVM);

  const format = createMemo(() => new Intl.NumberFormat(getLocale()));
  const tabs = createMemo<PipelineDetailsTab[]>(() => [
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
      <For each={tabs()}>
        {(key, index) => (
          <button
            id={`${props.id}-${key}`}
            type="button"
            role="tab"
            aria-selected={model.tab === key}
            aria-controls={`${props.id}-panel`}
            tabIndex={model.tab === key ? 0 : -1}
            onClick={() => model.selectTab(key)}
            onKeyDown={(event) => {
              const length = tabs().length;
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
              const tab = tabs()[next];
              model.selectTab(tab);
              document.getElementById(`${props.id}-${tab}`)?.focus();
            }}
          >
            {t(labels[key])}
            {count(key) != null && <span>{format().format(count(key)!)}</span>}
          </button>
        )}
      </For>
    </div>
  );
};
