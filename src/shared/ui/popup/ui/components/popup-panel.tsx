import { type JSX, mergeProps } from 'solid-js';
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
export const PopupPanel = (_props: PopupPanelProps) => {
  const _values = mergeProps(
    {
      floating: false,
    },
    _props,
  );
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
                _values.floating ? popup.setFloatingPanel : popup.setPopupRef,
              )
            }
            class={cn(
              'glass-overlay z-50 rounded-xl p-4',
              _values.floating
                ? 'fixed inset-auto m-0 text-inherit'
                : 'absolute top-[calc(100%+6px)]',
              _values.className,
            )}
            role="dialog"
            aria-label={_values.ariaLabel}
            onPointerEnter={_values.onPointerEnter}
            onPointerLeave={_values.onPointerLeave}
          >
            {_values.children}
          </div>
        );
        return _values.floating && !supportsPopover ? (
          <Portal mount={document.body}>{panel}</Portal>
        ) : (
          panel
        );
      })()}
    </>
  );
};
