import { observer } from 'mobx-react-lite';
import type { GitLabPipelineSummaryDC } from '@/shared/api/gitlab/data-contracts';
import type { PipelineStageStatus } from '@/shared/api/gitlab/endpoints/pipelines/overview/get-pipeline-stage-statuses';
import type { PipelineRunItem } from '@/widgets/pipeline-card/model/commits/history-run';
import { PipelineSummaryCard } from '@/widgets/pipeline-card/ui/components/overview/pipeline-summary-card';
import type { MergeRequestEnvironments } from '../../../../model/pipelines/merge-request-environments';
import { MrPipelineEnvironments } from './mr-pipeline-environments';
import './mr-pipeline-card.css';

export const MrPipelineCard = observer(
  ({
    card,
    pipeline,
    stages,
    environments,
  }: {
    card: PipelineRunItem;
    pipeline: Partial<GitLabPipelineSummaryDC>;
    stages: readonly PipelineStageStatus[];
    environments?: MergeRequestEnvironments;
  }) => (
    <PipelineSummaryCard card={card} pipeline={pipeline} stages={stages}>
      {environments && <MrPipelineEnvironments model={environments} />}
    </PipelineSummaryCard>
  ),
);
