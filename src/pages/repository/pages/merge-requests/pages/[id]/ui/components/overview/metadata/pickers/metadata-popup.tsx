import type { JSX } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { bindElement } from '@/shared/lib/solid/dom';
import { Plus } from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import type { MrMetadataEditor } from '../../../../../model/metadata/editor';
import './metadata-popup.css';
export const MetadataPopup = (props: {
  model: MrMetadataEditor;
  field: 'labels' | 'reviewers';
  label: string;
  children: JSX.Element;
}) => {
  const model = props.model;
  const open = () => model.field === props.field;
  const compact = () => props.field === 'labels';
  return (
    <Popup isOpen={open()} onClose={model.close}>
      <Popup.Trigger>
        {(ref) => (
          <button
            ref={(element) => bindElement(element, () => ref)}
            type="button"
            class={cn(
              'glass-control grid place-items-center rounded-full',
              compact() ? 'size-6' : 'size-8',
            )}
            aria-haspopup="dialog"
            aria-expanded={open()}
            aria-label={props.label}
            disabled={model.busy}
            onClick={() => model.togglePicker(props.field)}
          >
            <Plus
              className={compact() ? 'size-3' : 'size-4'}
              aria-hidden="true"
            />
          </button>
        )}
      </Popup.Trigger>
      <Popup.Panel
        floating
        ariaLabel={props.label}
        className={cn(
          compact()
            ? 'mr-label-popup w-[min(18rem,100cqi)] space-y-2 overflow-y-auto overscroll-contain p-2'
            : 'mr-reviewer-popup flex w-[min(24rem,100cqi)] flex-col',
        )}
      >
        {props.children}
      </Popup.Panel>
    </Popup>
  );
};
