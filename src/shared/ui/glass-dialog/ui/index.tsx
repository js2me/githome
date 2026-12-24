import { type JSX, mergeProps, splitProps } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { bindElement, type ElementRef } from '@/shared/lib/solid/dom';
export function GlassDialog(
  _props: JSX.DialogHtmlAttributes<HTMLDialogElement> & {
    className?: string;
    closeOnBackdrop?: boolean;
    ref?: ElementRef<HTMLDialogElement>;
  },
) {
  const _values = mergeProps(
    {
      closeOnBackdrop: true,
    },
    _props,
  );
  const [, props] = splitProps(_values, [
    'ref',
    'className',
    'children',
    'closeOnBackdrop',
  ]);
  return (
    <dialog
      {...props}
      ref={(element) => bindElement(element, () => _values.ref)}
      class={cn(
        'glass-overlay fixed inset-0 m-auto rounded-2xl text-fg-default',
        _values.className,
      )}
      onClick={(event) => {
        if (!_values.closeOnBackdrop || event.target !== event.currentTarget)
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
      {_values.children}
    </dialog>
  );
}
