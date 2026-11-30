import { observer } from 'mobx-react-lite';
import { RequestLabels } from '@/widgets/request-review/metadata/label-section';
import type { MrMetadataEditor } from '../../../../model/metadata/editor';
import { MetadataPicker } from './metadata-picker';

export const MergeRequestMetadata = observer(
  ({ model }: { model: MrMetadataEditor }) => (
    <>
      <RequestLabels
        labels={model.labels}
        onEdit={model.canUpdate ? () => model.open('labels') : undefined}
        dialog
        busy={model.busy}
      />
      {model.field === 'labels' && <MetadataPicker model={model} />}
    </>
  ),
);
