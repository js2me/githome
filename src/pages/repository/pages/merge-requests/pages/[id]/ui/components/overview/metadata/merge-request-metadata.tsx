import { useViewModel } from 'mobx-view-model-solid';
import { RequestLabels } from '@/widgets/request-review/ui/components/metadata/label-section';
import { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { LabelPicker } from './pickers/label-picker';
export const MergeRequestMetadata = () => {
  const model = useViewModel(MergeRequestDetailVM).metadata;
  const error = () => model.field === null && model.errorFor('labels');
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
