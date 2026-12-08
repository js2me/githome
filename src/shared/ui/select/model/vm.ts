import type {
  FocusEvent,
  KeyboardEvent,
  MouseEvent,
  ReactNode,
  PointerEvent as ReactPointerEvent,
} from 'react';
import { createRef } from 'yummies/mobx';
import { VM } from '@/shared/lib/view-models/vm';

export type SelectOption = {
  id: string;
  label: ReactNode;
  icon?: ReactNode;
  separatorBefore?: boolean;
} & ({ href: string; target?: '_self' | '_blank' } | { onSelect?: () => void });

type SelectPayload = {
  menuLabel: string;
  options: readonly SelectOption[];
  primaryAction?: {
    label: ReactNode;
    ariaLabel?: string;
    icon?: ReactNode;
    onSelect?: () => void;
  };
  openOnHover?: boolean;
  feedback?: string;
  className?: string;
};

export class SelectVM extends VM<SelectPayload> {
  readonly menu = createRef<HTMLDetailsElement>();
  readonly trigger = createRef<HTMLElement>();

  readonly close = (restoreFocus = false) => {
    if (restoreFocus) this.trigger.current?.focus({ preventScroll: true });
    if (this.menu.current) this.menu.current.open = false;
  };

  readonly onPointerEnter = (event: ReactPointerEvent<HTMLElement>) => {
    if (
      this.payload.openOnHover &&
      event.pointerType === 'mouse' &&
      this.menu.current
    )
      this.menu.current.open = true;
  };

  readonly onPointerLeave = (event: ReactPointerEvent<HTMLElement>) => {
    const menu = this.menu.current;
    if (this.payload.openOnHover && event.pointerType === 'mouse' && menu?.open)
      this.close(
        menu.contains(event.currentTarget.ownerDocument.activeElement),
      );
  };

  readonly onBlur = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) this.close();
  };

  readonly onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const menu = this.menu.current;
    if (event.key !== 'Escape' || !menu?.open) return;
    event.stopPropagation();
    this.close(menu.contains(event.currentTarget.ownerDocument.activeElement));
  };

  readonly onTriggerClick = (event: MouseEvent<HTMLElement>) => {
    if (
      !this.payload.openOnHover ||
      !(event.nativeEvent instanceof PointerEvent) ||
      event.nativeEvent.pointerType !== 'mouse'
    )
      return;
    // Hover already opened the disclosure. A mouse click keeps it open.
    event.preventDefault();
    if (this.menu.current) this.menu.current.open = true;
  };

  readonly onPrimaryClick = () => {
    this.payload.primaryAction?.onSelect?.();
    this.close();
  };
}
