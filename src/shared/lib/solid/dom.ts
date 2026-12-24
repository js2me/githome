import { createEffect, createMemo, onCleanup, untrack } from 'solid-js';

export type ElementEvent<E extends Event, T extends EventTarget> = E & {
  currentTarget: T;
};
export type InputChange<T extends EventTarget> = ElementEvent<Event, T> & {
  target: T;
};
export type ElementRef<T> = (element: T | null) => void;
export type CurrentElement<T> = { readonly current: T | null };

// View models expect a connected node and a matching detach notification.
export function bindElement<T extends Element>(
  element: T,
  read: () => ElementRef<T> | CurrentElement<T> | undefined | null,
) {
  const current = createMemo(read);
  createEffect(() => {
    const attach = current();
    if (!attach) return;
    if (typeof attach !== 'function') {
      const ref = attach as { current: T | null };
      ref.current = element;
      onCleanup(() => {
        if (ref.current === element) ref.current = null;
      });
      return;
    }
    untrack(() => attach(element));
    onCleanup(() => {
      // A shared callback ref may already point to the next active tab.
      if (!('current' in attach) || attach.current === element) attach(null);
    });
  });
}

// Keep property narrowing across JSX expressions while memoizing derived data.
export function derived<T>(read: () => T) {
  const value = createMemo(read);
  return {
    get value() {
      return value();
    },
  };
}

export function styleSize(value: string | number | null | undefined) {
  return typeof value === 'number' ? `${value}px` : (value ?? undefined);
}
declare module 'solid-js' {
  namespace JSX {
    interface CustomCaptureEvents {
      click: MouseEvent;
      focus: FocusEvent;
    }
  }
}
