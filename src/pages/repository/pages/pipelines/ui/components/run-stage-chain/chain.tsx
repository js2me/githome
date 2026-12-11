import { observer } from 'mobx-react-lite';
import type { CSSProperties } from 'react';
import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines/ui';
import { t } from '@/shared/lib/i18n';
import { buildRunStageChain } from '../../../model/run-stage-chain';
import type { RunProps } from '../run-presentation';
import './styles.css';

type Segments = ReturnType<
  typeof buildRunStageChain
>['stages'][number]['segments'];

const stageStyle = (
  segments: Segments,
): CSSProperties & { '--stage-blend': string } => {
  const total = segments.reduce((sum, segment) => sum + segment.count, 0);
  let offset = 0;
  let blend = '';
  const stops = segments.map(({ tone, count }) => {
    const color = `var(--compact-stage-${tone})`;
    const start = (offset / total) * 100;
    offset += count;
    const end = (offset / total) * 100;
    // Preserve the previous sectors' combined weight when adding this sector.
    blend = blend
      ? `color-mix(in oklab, ${blend}, ${color} ${(count / offset) * 100}%)`
      : color;
    return `${color} ${start}% ${end}%`;
  });
  return {
    background:
      segments.length === 1 ? blend : `conic-gradient(${stops.join(', ')})`,
    '--stage-blend': blend,
  };
};

const describeStatuses = (segments: Segments) =>
  segments
    .flatMap(({ statuses }) =>
      statuses.map(
        ([status, count]) => `${pipelineStatusLabel(status)} · ${count}`,
      ),
    )
    .join(', ');

const hasRunningJobs = (segments: Segments) =>
  segments.some(({ tone }) => tone === 'running');

const nodeClass =
  'pipeline-stage-chain-node motion-safe:data-[running]:after:animate-ping';

export const RunStageChain = observer(
  ({ model, run, statusId }: RunProps & { statusId: string }) => {
    const list = model.pipelineList;
    const summary = list.pipelineJobSummariesQuery.data?.[run.id];
    if (!summary?.jobs.length) {
      return (
        <div className="pipeline-status" id={statusId}>
          <PipelineStatus status={run.status} />
        </div>
      );
    }

    const { stages, overflow, jobLabel } = buildRunStageChain(
      summary.jobs,
      summary.stageOrder,
    );
    const stageLabels = stages.map(({ name, segments }) => {
      const statuses = describeStatuses(segments);
      return name ? `${name} — ${statuses}` : statuses;
    });
    const overflowNames = overflow?.names.filter(Boolean).join(', ');
    const overflowNumber = overflow ? `+${overflow.names.length}` : null;
    const overflowLabel = overflow
      ? `${overflowNumber}${overflowNames ? ` (${overflowNames})` : ''} — ${describeStatuses(overflow.segments)}`
      : null;
    const jobDescription =
      jobLabel && `${jobLabel.name} — ${pipelineStatusLabel(jobLabel.status)}`;
    return (
      <div className="pipeline-status">
        <span className="sr-only" id={statusId}>
          {pipelineStatusLabel(run.status)}
          {` · ${stageLabels.join(' / ')}`}
          {overflowLabel && ` / ${overflowLabel}`}
          {jobDescription && ` · ${jobDescription}`}
        </span>
        <button
          className="pipeline-stage-chain"
          type="button"
          aria-haspopup="dialog"
          aria-label={t('pipelines.openPipeline', { v1: run.id })}
          aria-describedby={statusId}
          onClick={() => model.openDetails(run)}
        >
          <span className="pipeline-stage-chain-nodes" aria-hidden>
            {stages.map(({ name, segments }, index) => (
              <span
                className={nodeClass}
                key={name ?? ''}
                data-running={hasRunningJobs(segments) || undefined}
                title={stageLabels[index]}
                style={stageStyle(segments)}
              />
            ))}
            {overflow && (
              <span
                className={`${nodeClass} pipeline-stage-chain-overflow`}
                data-running={hasRunningJobs(overflow.segments) || undefined}
                title={overflowLabel ?? undefined}
                style={stageStyle(overflow.segments)}
              >
                <span>{overflowNumber}</span>
              </span>
            )}
          </span>
          {jobLabel && (
            <span
              className="pipeline-stage-chain-job"
              style={{ color: `var(--compact-stage-${jobLabel.status})` }}
              title={jobDescription ?? undefined}
              aria-hidden
            >
              {jobLabel.name}
            </span>
          )}
        </button>
      </div>
    );
  },
);
