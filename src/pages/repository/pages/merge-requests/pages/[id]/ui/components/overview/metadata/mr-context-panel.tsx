import { observer } from 'mobx-react-lite';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { MrPipelines } from '../pipelines/mr-pipelines';
import { MergeRequestMetadata } from './merge-request-metadata';

export const MrContextPanel = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    return (
      <>
        <MergeRequestMetadata model={model.metadata} />
        <MrPipelines model={model} />
      </>
    );
  },
);
