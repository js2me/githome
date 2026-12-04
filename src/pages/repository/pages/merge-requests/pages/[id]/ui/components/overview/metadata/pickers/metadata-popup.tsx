import { Plus } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';
import { Popup } from '@/shared/ui/popup/ui';
import type { MrMetadataEditor } from '../../../../../model/metadata/editor';
import './metadata-popup.css';

export const MetadataPopup = observer(
  ({
    model,
    field,
    label,
    children,
  }: {
    model: MrMetadataEditor;
    field: 'labels' | 'reviewers';
    label: string;
    children: ReactNode;
  }) => {
    const open = model.field === field;
    const compact = field === 'labels';
    return (
      <Popup isOpen={open} onClose={model.close}>
        <Popup.Trigger>
          {(ref) => (
            <button
              ref={ref}
              type="button"
              className={cn(
                'glass-control grid place-items-center rounded-full',
                compact ? 'size-6' : 'size-8',
              )}
              aria-haspopup="dialog"
              aria-expanded={open}
              aria-label={label}
              disabled={model.busy}
              onClick={(event) =>
                model.togglePicker(field, event.currentTarget)
              }
            >
              <Plus className={compact ? 'size-3' : 'size-4'} aria-hidden />
            </button>
          )}
        </Popup.Trigger>
        <Popup.Panel
          ariaLabel={label}
          className={cn(
            'start-0 mr-metadata-popup',
            compact
              ? 'mr-label-popup max-h-[min(22rem,45dvh)] w-[min(18rem,100cqi)] space-y-2 overflow-y-auto overscroll-contain p-2'
              : 'mr-reviewer-popup flex max-h-[min(26rem,45dvh)] w-[min(24rem,100cqi)] flex-col',
            model.pickerAbove && 'mr-metadata-popup--above',
          )}
        >
          {children}
        </Popup.Panel>
      </Popup>
    );
  },
);
