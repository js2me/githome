import { createSignal } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ChevronDown } from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';

export function ResolveReply(props: {
  disabled: boolean;
  onResolve: () => void;
}) {
  const [open, setOpen] = createSignal(false);
  let trigger: HTMLButtonElement;
  const close = () => setOpen(false);
  return (
    <Popup isOpen={open()} onClose={close} unwrapped>
      <Popup.Trigger>
        {(ref) => (
          <button
            type="button"
            data-draft-options
            aria-label={t('draftNote.options')}
            title={t('draftNote.options')}
            aria-haspopup="dialog"
            aria-expanded={open()}
            class="gh-btn gh-btn-sm gh-btn-icon rounded-s-none border-s-0"
            disabled={props.disabled}
            ref={(button) => {
              trigger = button;
              bindElement(button, () => ref);
            }}
            onClick={() => setOpen(!open())}
          >
            <ChevronDown aria-hidden="true" />
          </button>
        )}
      </Popup.Trigger>
      <Popup.Panel
        ariaLabel={t('draftNote.options')}
        className="w-64 overflow-auto p-1!"
        floating
      >
        <button
          type="button"
          data-draft-resolve
          class="grid w-full cursor-pointer gap-1 whitespace-normal rounded-lg px-3 py-2 text-start font-sans text-[13px] text-fg-default hover:bg-canvas-subtle focus-visible:bg-canvas-subtle"
          ref={(button) =>
            queueMicrotask(() => button.focus({ preventScroll: true }))
          }
          disabled={props.disabled}
          onClick={() => {
            close();
            trigger.focus({ preventScroll: true });
            props.onResolve();
          }}
        >
          <span class="font-medium">{t('draftNote.saveAndResolve')}</span>
          <span class="gh-hint">{t('draftNote.resolveHint')}</span>
        </button>
      </Popup.Panel>
    </Popup>
  );
}
