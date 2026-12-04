export function connectReviewShortcuts(
  document: Document,
  signal: AbortSignal,
  actions: {
    openPipeline: () => void;
    openMerge: () => void;
    setReaction: (name: 'thumbsup' | 'thumbsdown') => void;
  },
) {
  document.addEventListener(
    'keydown',
    (event) => {
      if (
        !event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.isComposing ||
        event.defaultPrevented
      )
        return;

      if (
        event
          .composedPath()
          .some(
            (target) =>
              target instanceof HTMLElement &&
              (target.isContentEditable ||
                target.matches('input, textarea, select, [role="textbox"]')),
          ) ||
        document.querySelector(
          'dialog[open], [role="dialog"][aria-modal="true"]',
        )
      )
        return;

      const run =
        event.code === 'KeyL'
          ? () =>
              actions.setReaction(event.shiftKey ? 'thumbsdown' : 'thumbsup')
          : event.shiftKey
            ? null
            : event.code === 'KeyP'
              ? actions.openPipeline
              : event.code === 'KeyM'
                ? actions.openMerge
                : null;
      if (!run) return;
      event.preventDefault();
      if (!event.repeat) run();
    },
    { signal },
  );
}
