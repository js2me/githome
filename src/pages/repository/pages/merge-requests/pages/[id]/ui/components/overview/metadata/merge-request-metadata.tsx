import { observer } from 'mobx-react-lite';
import { RequestLabels } from '@/widgets/request-review/ui/components/metadata/label-section';
import type { MrMetadataEditor } from '../../../../model/metadata/editor';
import { LabelPicker } from './pickers/label-picker';

export const MergeRequestMetadata = observer(
  ({ model }: { model: MrMetadataEditor }) => {
    const { canUpdate } = model;
    const error = model.field === null && model.errorFor('labels');

    return (
      <RequestLabels
        labels={model.labels}
        addControl={canUpdate ? <LabelPicker model={model} /> : undefined}
        onRemove={
          canUpdate ? (label) => void model.setLabel(label, false) : undefined
        }
        suggestions={canUpdate ? model.labelSuggestions : undefined}
        onApplySuggestion={
          canUpdate ? (label) => void model.setLabel(label, true) : undefined
        }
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
    );
  },
);
