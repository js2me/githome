import type { GitLabPipelineSummaryDC } from '@/shared/api/gitlab/data-contracts';
import type { PipelineStageSummary } from '@/shared/api/gitlab/endpoints/pipelines/overview/get-pipeline-stage-summary';
import type { PipelineRunItem } from '@/widgets/pipeline-card/model/commits/history-run';
import { PipelineSummaryCard } from '@/widgets/pipeline-card/ui/components/overview/pipeline-summary-card';
import type { MergeRequestEnvironments } from '../../../../model/pipelines/merge-request-environments';
import { MrPipelineEnvironments } from './mr-pipeline-environments';
import './mr-pipeline-card.css';
export const MrPipelineCard = (props: {
  card: PipelineRunItem;
  pipeline: Partial<GitLabPipelineSummaryDC>;
  stageSummary?: PipelineStageSummary | null;
  environments?: MergeRequestEnvironments;
}) => {
  return (
    <PipelineSummaryCard
      card={props.card}
      pipeline={props.pipeline}
      stageSummary={props.stageSummary}
    >
      {props.environments && (
        <MrPipelineEnvironments model={props.environments} />
      )}
    </PipelineSummaryCard>
  );
};
