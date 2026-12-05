import { observer } from 'mobx-react-lite';
import { PipelineStatusButton } from '@/widgets/pipeline-card/ui/components/overview/pipeline-status-button';
import type { MergeRequestPipelines } from '../../../../model/pipelines/merge-request-pipelines';

export const MrPipelineLabel = observer(
  ({ model }: { model: MergeRequestPipelines }) => {
    const [entry] = model.cards;
    return entry ? (
      <PipelineStatusButton
        pipeline={entry.pipeline}
        className="mr-pipeline-label"
        onOpen={() => model.open(entry)}
      />
    ) : null;
  },
);
