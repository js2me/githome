const appBackEvent = 'githome:app-back';

export function requestAppBack() {
  return !window.dispatchEvent(new Event(appBackEvent, { cancelable: true }));
}

export function onAppBack(handle: () => boolean, signal: AbortSignal) {
  window.addEventListener(
    appBackEvent,
    (event) => {
      if (!event.defaultPrevented && handle()) event.preventDefault();
    },
    { signal },
  );
}
