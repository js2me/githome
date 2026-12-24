import type { JSX } from 'solid-js';
import { usePopupContext } from '../popup-context';
export const PopupTrigger = (_props: {
  children: (setTriggerRef: (node: HTMLElement | null) => void) => JSX.Element;
}) => {
  const { setTriggerRef } = usePopupContext();
  return _props.children(setTriggerRef);
};
