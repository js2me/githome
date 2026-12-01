import { observer } from 'mobx-react-lite';
import { RequestLabels } from '@/widgets/request-review/metadata/label-section';
import type { MrMetadataEditor } from '../../../../model/metadata/editor';
import { MetadataPicker } from './metadata-picker';

export const MergeRequestMetadata = observer(
  ({ model }: { model: MrMetadataEditor }) => {
    const { canUpdate } = model;
    const error = model.field === null && model.errorFor('labels');

    return (
      <>
        <RequestLabels
          labels={model.labels}
          onAdd={canUpdate ? () => model.open('labels') : undefined}
          onRemove={
            canUpdate ? (label) => void model.setLabel(label, false) : undefined
          }
          suggestions={canUpdate ? model.labelSuggestions : undefined}
          onApplySuggestion={
            canUpdate ? (label) => void model.setLabel(label, true) : undefined
          }
          dialog
          busy={model.busy}
        >
          {error && (
            <p
              role="alert"
              className="whitespace-pre-line text-[var(--color-danger-fg)] text-xs"
            >
              {error}
            </p>
          )}
        </RequestLabels>
        {model.field === 'labels' && <MetadataPicker model={model} />}
      </>
    );
  },
);
