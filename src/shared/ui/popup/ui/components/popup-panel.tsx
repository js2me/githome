import type { JSX } from 'solid-js';
import { Portal } from 'solid-js/web';
import { cn } from '@/shared/lib/cn';
import { bindElement } from '@/shared/lib/solid/dom';
import { supportsPopover } from '../../model/position-panel';
import { usePopupContext } from '../popup-context';

interface PopupPanelProps {
  ariaLabel: string;
  className?: string;
  children: JSX.Element;
  floating?: boolean;
  onPointerEnter?: JSX.EventHandler<HTMLDivElement, PointerEvent>;
  onPointerLeave?: JSX.EventHandler<HTMLDivElement, PointerEvent>;
}
export const PopupPanel = (props: PopupPanelProps) => {
  const popup = usePopupContext();
  return (
    <>
      {(() => {
        if (!popup.isOpen) {
          return null;
        }
        const panel = (
          <div
            ref={(element) =>
              bindElement(element, () =>
                props.floating ? popup.setFloatingPanel : popup.setPopupRef,
              )
            }
            class={cn(
              'glass-overlay z-50 rounded-xl p-4',
              props.floating
                ? 'fixed inset-auto m-0 text-inherit'
                : 'absolute top-[calc(100%+6px)]',
              props.className,
            )}
            role="dialog"
            aria-label={props.ariaLabel}
            onPointerEnter={props.onPointerEnter}
            onPointerLeave={props.onPointerLeave}
          >
            {props.children}
          </div>
        );
        return props.floating && !supportsPopover ? (
          <Portal mount={document.body}>{panel}</Portal>
        ) : (
          panel
        );
      })()}
    </>
  );
};
