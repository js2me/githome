import type { JSX } from 'solid-js';
import { usePopupContext } from '../popup-context';
export const PopupTrigger = (props: {
  children: (setTriggerRef: (node: HTMLElement | null) => void) => JSX.Element;
}) => {
  const { setTriggerRef } = usePopupContext();
  return props.children(setTriggerRef);
};
