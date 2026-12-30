// The browser can exhaust its history activation budget after repeated Escape
// presses. A non-cancelable native close would bypass the form's draft guard.
// Let the dialog close, then deliver one cancelable request after restoring
// it. A confirmation opened by that request must stay above its parent.
export function guardDialogCancel(dialog: HTMLDialogElement) {
  const listen = (event: Event) => {
    if (
      event.target !== dialog ||
      event.cancelable ||
      !event.isTrusted ||
      !dialog.open
    )
      return;
    event.stopImmediatePropagation();
    const focus = dialog.ownerDocument.activeElement;
    dialog.addEventListener(
      'close',
      (closed) => {
        closed.stopImmediatePropagation();
        if (!dialog.isConnected || dialog.open) return;
        dialog.showModal();
        if (focus instanceof HTMLElement && dialog.contains(focus))
          focus.focus({ preventScroll: true });
        if (
          dialog.dispatchEvent(new Event('cancel', { cancelable: true })) &&
          dialog.open
        )
          dialog.close();
      },
      { capture: true, once: true },
    );
  };
  dialog.addEventListener('cancel', listen, true);
  return () => dialog.removeEventListener('cancel', listen, true);
}
