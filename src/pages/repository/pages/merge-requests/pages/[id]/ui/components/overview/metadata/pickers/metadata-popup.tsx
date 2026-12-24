import type { JSX } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { bindElement, derived } from '@/shared/lib/solid/dom';
import { Plus } from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import type { MrMetadataEditor } from '../../../../../model/metadata/editor';
import './metadata-popup.css';
export const MetadataPopup = (_props: {
  model: MrMetadataEditor;
  field: 'labels' | 'reviewers';
  label: string;
  children: JSX.Element;
}) => {
  const model = _props.model;
  const open = derived(() => model.field === _props.field);
  const compact = derived(() => _props.field === 'labels');
  return (
    <Popup isOpen={open.value} onClose={model.close}>
      <Popup.Trigger>
        {(ref) => (
          <button
            ref={(element) => bindElement(element, () => ref)}
            type="button"
            class={cn(
              'glass-control grid place-items-center rounded-full',
              compact.value ? 'size-6' : 'size-8',
            )}
            aria-haspopup="dialog"
            aria-expanded={open.value}
            aria-label={_props.label}
            disabled={model.busy}
            onClick={() => model.togglePicker(_props.field)}
          >
            <Plus
              className={compact.value ? 'size-3' : 'size-4'}
              aria-hidden="true"
            />
          </button>
        )}
      </Popup.Trigger>
      <Popup.Panel
        floating
        ariaLabel={_props.label}
        className={cn(
          compact.value
            ? 'mr-label-popup w-[min(18rem,100cqi)] space-y-2 overflow-y-auto overscroll-contain p-2'
            : 'mr-reviewer-popup flex w-[min(24rem,100cqi)] flex-col',
        )}
      >
        {_props.children}
      </Popup.Panel>
    </Popup>
  );
};
