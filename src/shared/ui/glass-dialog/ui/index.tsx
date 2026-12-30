import { type JSX, onCleanup, splitProps } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { bindElement, type ElementRef } from '@/shared/lib/solid/dom';
import { guardDialogCancel } from '../model/dismissal';
export function GlassDialog(
  props: JSX.DialogHtmlAttributes<HTMLDialogElement> & {
    className?: string;
    closeOnBackdrop?: boolean;
    ref?: ElementRef<HTMLDialogElement>;
  },
) {
  const [, rest] = splitProps(props, [
    'ref',
    'className',
    'children',
    'closeOnBackdrop',
  ]);
  return (
    <dialog
      {...rest}
      ref={(element) => {
        if (props.onCancel) onCleanup(guardDialogCancel(element));
        bindElement(element, () => props.ref);
      }}
      class={cn(
        'glass-overlay fixed inset-0 m-auto rounded-2xl text-fg-default',
        props.className,
      )}
      onClick={(event) => {
        if (
          props.closeOnBackdrop === false ||
          event.target !== event.currentTarget
        )
          return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        )
          event.currentTarget.close();
      }}
    >
      {props.children}
    </dialog>
  );
}
