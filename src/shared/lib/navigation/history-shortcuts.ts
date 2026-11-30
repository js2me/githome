export function connectHistoryShortcuts(
  target: EventTarget,
  navigate: (direction: -1 | 1) => void,
) {
  const onKeyDown = (event: Event) => {
    const key = event as KeyboardEvent;
    if (
      !key.altKey ||
      key.ctrlKey ||
      key.metaKey ||
      key.shiftKey ||
      key.isComposing ||
      key.defaultPrevented ||
      (key.key !== 'ArrowLeft' && key.key !== 'ArrowRight')
    ) {
      return;
    }

    key.preventDefault();
    key.stopPropagation();
    if (!key.repeat) navigate(key.key === 'ArrowLeft' ? -1 : 1);
  };

  const options = { capture: true };
  target.addEventListener('keydown', onKeyDown, options);
  return () => target.removeEventListener('keydown', onKeyDown, options);
}
