import { createMemo } from 'solid-js';
import { RequestLabels } from '@/widgets/request-review/ui/components/metadata/label-section';
import type { MrMetadataEditor } from '../../../../model/metadata/editor';
import { LabelPicker } from './pickers/label-picker';
export const MergeRequestMetadata = ({
  model,
}: {
  model: MrMetadataEditor;
}) => {
  const error = createMemo(
    () => model.field === null && model.errorFor('labels'),
  );
  return (
    <RequestLabels
      labels={model.labels}
      addControl={model.canUpdate ? <LabelPicker model={model} /> : undefined}
      onRemove={
        model.canUpdate
          ? (label) => void model.setLabel(label, false)
          : undefined
      }
      suggestions={model.canUpdate ? model.labelSuggestions : undefined}
      onApplySuggestion={
        model.canUpdate
          ? (label) => void model.setLabel(label, true)
          : undefined
      }
      busy={model.busy}
    >
      {error() && (
        <p
          role="alert"
          class="whitespace-pre-line text-[var(--color-danger-fg)] text-xs"
        >
          {error()}
        </p>
      )}
    </RequestLabels>
  );
};
