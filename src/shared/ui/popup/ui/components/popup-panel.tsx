import type { PointerEventHandler, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/shared/lib/cn';
import { supportsPopover } from '../../model/position-panel';
import { usePopupContext } from '../popup-context';

interface PopupPanelProps {
  ariaLabel: string;
  className?: string;
  children: ReactNode;
  floating?: boolean;
  onPointerEnter?: PointerEventHandler<HTMLDivElement>;
  onPointerLeave?: PointerEventHandler<HTMLDivElement>;
}

export const PopupPanel = ({
  ariaLabel,
  className,
  children,
  floating = false,
  onPointerEnter,
  onPointerLeave,
}: PopupPanelProps) => {
  const { isOpen, setPopupRef, setFloatingPanel } = usePopupContext();

  if (!isOpen) {
    return null;
  }

  const panel = (
    <div
      ref={floating ? setFloatingPanel : setPopupRef}
      className={cn(
        'glass-overlay z-50 rounded-xl p-4',
        floating
          ? 'fixed inset-auto m-0 text-inherit'
          : 'absolute top-[calc(100%+6px)]',
        className,
      )}
      role="dialog"
      aria-label={ariaLabel}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      {children}
    </div>
  );
  return floating && !supportsPopover
    ? createPortal(panel, document.body)
    : panel;
};
