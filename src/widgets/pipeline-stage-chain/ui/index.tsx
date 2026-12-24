import { type JSX, mergeProps } from 'solid-js';
import { pipelineStatusLabel } from '@/entities/gitlab-pipelines/ui';
import type { PipelineStageSummary } from '@/shared/api/gitlab/endpoints/pipelines/overview/get-pipeline-stage-summary';
import { t } from '@/shared/lib/i18n';
import {
  buildRunStageChain,
  buildStageStatusChain,
} from '../model/run-stage-chain';
import './styles.css';

type Segments = ReturnType<
  typeof buildRunStageChain
>['stages'][number]['segments'];
const stageStyle = (
  segments: Segments,
): JSX.CSSProperties & {
  '--stage-blend': string;
} => {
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
const describeStatuses = (segments: Segments, showCounts = true) =>
  segments
    .flatMap(({ statuses }) =>
      statuses.map(([status, count]) =>
        showCounts
          ? `${pipelineStatusLabel(status)} · ${count}`
          : pipelineStatusLabel(status),
      ),
    )
    .join(', ');
const hasRunningJobs = (segments: Segments) =>
  segments.some(({ tone }) => tone === 'running');
const nodeClass =
  'pipeline-stage-chain-node motion-safe:not-pointer-coarse:data-[running]:after:animate-ping';
interface Props {
  summary: PipelineStageSummary | undefined;
  statusId: string;
  status?: string;
  size?: 's' | 'm';
}
export const PipelineStageChain = (_props: Props) => {
  const _values = mergeProps(
    {
      size: 'm',
    },
    _props,
  );
  return (
    <>
      {(() => {
        if (!_values.summary) {
          return (
            <span
              class="pipeline-stage-chain"
              data-size={_values.size}
              aria-busy="true"
            >
              <span class="sr-only" id={_values.statusId}>
                {_values.status && `${pipelineStatusLabel(_values.status)} · `}
                {t('pipelines.loadingJobs')}
              </span>
              <span class="pipeline-stage-chain-nodes" aria-hidden="true">
                {[1, 2, 3, 4].map((_key) => (
                  <span class="pipeline-stage-chain-node" />
                ))}
              </span>
            </span>
          );
        }
        const { stages, overflow, jobLabel } =
          'jobs' in _values.summary
            ? buildRunStageChain(
                _values.summary.jobs,
                _values.summary.stageOrder,
              )
            : buildStageStatusChain(_values.summary.stages);
        const compact = _values.size === 's';
        const stageLabels = stages.map(({ name, segments }) => {
          const statuses = describeStatuses(
            segments,
            'jobs' in _values.summary!,
          );
          return name ? `${name} — ${statuses}` : statuses;
        });
        const overflowNames = overflow?.names.filter(Boolean).join(', ');
        const overflowNumber = overflow ? `+${overflow.names.length}` : null;
        const overflowLabel = overflow
          ? `${overflowNumber}${overflowNames ? ` (${overflowNames})` : ''} — ${describeStatuses(overflow.segments)}`
          : null;
        const jobDescription =
          jobLabel &&
          `${jobLabel.name} — ${pipelineStatusLabel(jobLabel.status)}`;
        const title = (label: string, names: (string | null)[]) =>
          compact && jobLabel && names.includes(jobLabel.stage)
            ? `${label}\n${jobDescription}`
            : label;
        return (
          <span class="pipeline-stage-chain" data-size={_values.size}>
            <span class="sr-only" id={_values.statusId}>
              {_values.status && `${pipelineStatusLabel(_values.status)} · `}
              {stageLabels.join(' / ')}
              {overflowLabel && ` / ${overflowLabel}`}
              {jobDescription && ` · ${jobDescription}`}
            </span>
            <span class="pipeline-stage-chain-nodes" aria-hidden="true">
              {stages.map(({ name, segments }, index) => (
                <span
                  class={nodeClass}
                  data-running={hasRunningJobs(segments) || undefined}
                  title={title(stageLabels[index], [name])}
                  style={stageStyle(segments)}
                />
              ))}
              {overflow && (
                <span
                  class={`${nodeClass} pipeline-stage-chain-overflow`}
                  data-running={hasRunningJobs(overflow.segments) || undefined}
                  title={
                    overflowLabel
                      ? title(overflowLabel, overflow.names)
                      : undefined
                  }
                  style={stageStyle(overflow.segments)}
                >
                  <span>{overflowNumber}</span>
                </span>
              )}
            </span>
            {!compact && jobLabel && (
              <span
                class="pipeline-stage-chain-job"
                style={{
                  color: `var(--compact-stage-${jobLabel.status})`,
                }}
                title={jobDescription ?? undefined}
                aria-hidden="true"
              >
                {jobLabel.name}
              </span>
            )}
          </span>
        );
      })()}
    </>
  );
};
