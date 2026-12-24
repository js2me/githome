import type { JSX } from 'solid-js';
import { createRef } from 'yummies/mobx';
import type {
  CurrentElement,
  ElementEvent,
  ElementRef,
} from '@/shared/lib/solid/dom';
import { VM } from '@/shared/lib/view-models/vm';
export type SelectOption = {
  id: string;
  label: JSX.Element;
  ariaLabel?: string;
  icon?: JSX.Element;
  selected?: boolean;
  separatorBefore?: boolean;
} & (
  | {
      href: string;
      target?: '_self' | '_blank';
    }
  | {
      onSelect?: () => void;
    }
);
type SelectPayload = {
  menuLabel: string;
  menuIcon?: JSX.Element;
  options?: readonly SelectOption[];
  popup?: {
    content: JSX.Element;
    className?: string;
    ref?: ElementRef<HTMLDivElement>;
  };
  detailsRef?: CurrentElement<HTMLDetailsElement>;
  onOpenChange?: (open: boolean) => void;
  size?: 's' | 'm';
  disabled?: boolean;
  menuAlign?: 'start' | 'end';
  primaryAction?: {
    label: JSX.Element;
    ariaLabel?: string;
    icon?: JSX.Element;
    onSelect?: () => void;
  };
  openOnHover?: boolean;
  feedback?: string;
  className?: string;
  triggerClassName?: string;
};
export class SelectVM extends VM<SelectPayload> {
  private readonly internalMenu = createRef<HTMLDetailsElement>();
  readonly trigger = createRef<HTMLElement>();
  get menu() {
    return this.payload.detailsRef ?? this.internalMenu;
  }
  readonly close = (restoreFocus = false) => {
    if (restoreFocus)
      this.trigger.current?.focus({
        preventScroll: true,
      });
    if (this.menu.current) this.menu.current.open = false;
  };
  readonly onPointerEnter = (
    event: ElementEvent<PointerEvent, HTMLElement>,
  ) => {
    if (
      !this.payload.disabled &&
      this.payload.openOnHover &&
      event.pointerType === 'mouse' &&
      this.menu.current
    )
      this.menu.current.open = true;
  };
  readonly onPointerLeave = (
    event: ElementEvent<PointerEvent, HTMLElement>,
  ) => {
    const menu = this.menu.current;
    if (this.payload.openOnHover && event.pointerType === 'mouse' && menu?.open)
      this.close(
        menu.contains(event.currentTarget.ownerDocument.activeElement),
      );
  };
  readonly onBlur = (event: ElementEvent<FocusEvent, HTMLElement>) => {
    if (
      !event.currentTarget.contains(
        event.relatedTarget instanceof Node ? event.relatedTarget : null,
      )
    )
      this.close();
  };
  readonly onKeyDown = (event: ElementEvent<KeyboardEvent, HTMLElement>) => {
    const menu = this.menu.current;
    if (event.key !== 'Escape' || !menu?.open) return;
    event.stopPropagation();
    this.close(menu.contains(event.currentTarget.ownerDocument.activeElement));
  };
  readonly onTriggerClick = (event: ElementEvent<MouseEvent, HTMLElement>) => {
    if (this.payload.disabled) {
      event.preventDefault();
      return;
    }
    if (
      !this.payload.openOnHover ||
      !(event instanceof PointerEvent) ||
      event.pointerType !== 'mouse'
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
