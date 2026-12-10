import { observer } from 'mobx-react-lite';
import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines/ui';
import { t } from '@/shared/lib/i18n';
import { buildJobBattery } from '../../../model/job-battery';
import type { RunProps } from '../run-presentation';
import './styles.css';

export const JobBattery = observer(
  ({ model, run, statusId }: RunProps & { statusId: string }) => {
    const list = model.pipelineList;
    const jobs = list.pipelineJobSummariesQuery.data?.[run.id];
    if (!jobs?.length) {
      return (
        <div className="pipeline-status" id={statusId}>
          <PipelineStatus status={run.status} />
        </div>
      );
    }

    const { segments, lastSuccessfulJob } = buildJobBattery(jobs);
    const lastSuccessfulName = lastSuccessfulJob?.name;
    const lastSuccessfulLabel = lastSuccessfulName
      ? t('pipelines.lastSuccessfulJob', { name: lastSuccessfulName })
      : null;
    const summaries = segments.map(({ statuses }) =>
      statuses
        .map(([status, count]) => `${pipelineStatusLabel(status)} · ${count}`)
        .join(', '),
    );
    return (
      <div className="pipeline-status">
        <span className="sr-only" id={statusId}>
          {pipelineStatusLabel(run.status)}
          {` · ${summaries.join(', ')}`}
          {lastSuccessfulLabel && ` · ${lastSuccessfulLabel}`}
        </span>
        <button
          className="pipeline-job-battery"
          type="button"
          aria-haspopup="dialog"
          aria-label={t('pipelines.openPipeline', { v1: run.id })}
          aria-describedby={statusId}
          onClick={() => model.openDetails(run)}
        >
          <span className="pipeline-job-battery-strip" aria-hidden>
            {segments.map(({ tone, count }, index) => (
              <span
                className="pipeline-job-battery-segment"
                key={tone}
                data-tone={tone}
                title={summaries[index]}
                style={{ flexGrow: count }}
              />
            ))}
          </span>
          {lastSuccessfulName && (
            <span
              className="pipeline-job-battery-last-success"
              title={lastSuccessfulLabel ?? undefined}
              aria-hidden
            >
              {lastSuccessfulName}
            </span>
          )}
        </button>
      </div>
    );
  },
);
