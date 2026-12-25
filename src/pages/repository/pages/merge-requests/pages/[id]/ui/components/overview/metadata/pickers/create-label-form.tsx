import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import type { MrMetadataEditor } from '../../../../../model/metadata/editor';
export const CreateLabelForm = ({ model }: { model: MrMetadataEditor }) => {
  return (
    <form
      class="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void model.saveLabel();
      }}
    >
      <label class="grid gap-1 text-sm">
        {t('mrMetadata.labelName')}
        <input
          ref={(element) => bindElement(element, () => model.focusPickerInput)}
          class="glass-input rounded-lg px-3 py-2"
          required
          value={model.labelName}
          onInput={(event) =>
            model.updateLabelDraft('name', event.currentTarget.value)
          }
        />
      </label>
      <label class="grid gap-1 text-sm">
        {t('mrMetadata.labelDescription')}
        <textarea
          class="glass-input min-h-16 rounded-lg px-3 py-2"
          value={model.labelDescription}
          onInput={(event) =>
            model.updateLabelDraft('description', event.currentTarget.value)
          }
        />
      </label>
      <label class="flex items-center gap-3 text-sm">
        {t('mrMetadata.labelColor')}
        <input
          type="color"
          class="glass-input h-9 w-12 cursor-pointer rounded-lg p-1"
          value={model.labelColor}
          onChange={(event) =>
            model.updateLabelDraft('color', event.currentTarget.value)
          }
        />
        <span class="font-mono text-fg-muted text-xs">{model.labelColor}</span>
      </label>
      <div class="flex flex-wrap gap-2">
        <button
          type="submit"
          class="glass-primary min-h-9 rounded-lg px-3 text-sm"
          disabled={model.busy || !model.labelName.trim()}
        >
          {t('mrMetadata.createAndApply')}
        </button>
        <button
          type="button"
          class="glass-control min-h-9 rounded-lg px-3 text-sm"
          disabled={model.busy}
          onClick={model.cancelLabel}
        >
          {t('common.cancel')}
        </button>
      </div>
    </form>
  );
};
