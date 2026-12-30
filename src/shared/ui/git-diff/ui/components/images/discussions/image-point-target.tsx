import { createSignal, onMount } from 'solid-js';
import { imagePointFromClient } from '@/shared/lib/diff/images/position';
import { t } from '@/shared/lib/i18n';
import type { ImageAnnotations } from '../../../../model/images/notes';

export const ImagePointTarget = (props: { annotations: ImageAnnotations }) => {
  let target!: HTMLButtonElement;
  const { width, height } = props.annotations.size;
  const [cursor, setCursor] = createSignal({
    x: props.annotations.selected?.x ?? Math.round(width / 2),
    y: props.annotations.selected?.y ?? Math.round(height / 2),
  });
  onMount(() => target.focus({ preventScroll: true }));
  return (
    <button
      ref={target}
      type="button"
      data-image-point-target
      aria-label={t('diff.imagePointInstructions')}
      aria-keyshortcuts="ArrowLeft ArrowRight ArrowDown ArrowUp Enter Escape"
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          const toggle = target
            .closest('figure,dialog')
            ?.querySelector<HTMLButtonElement>('[data-image-pin-choose]');
          props.annotations.choose();
          toggle?.focus({ preventScroll: true });
          return;
        }
        const delta = event.shiftKey ? 10 : 1;
        const dx =
          event.key === 'ArrowLeft'
            ? -delta
            : event.key === 'ArrowRight'
              ? delta
              : 0;
        const dy =
          event.key === 'ArrowUp'
            ? -delta
            : event.key === 'ArrowDown'
              ? delta
              : 0;
        if (!dx && !dy) return;
        event.preventDefault();
        event.stopPropagation();
        setCursor(({ x, y }) => ({
          x: Math.max(0, Math.min(width, x + dx)),
          y: Math.max(0, Math.min(height, y + dy)),
        }));
      }}
      onClick={(event) => {
        const point =
          event.detail === 0
            ? { width, height, ...cursor() }
            : imagePointFromClient(
                { width, height },
                event.currentTarget.getBoundingClientRect(),
                event,
              );
        if (point) props.annotations.place(point);
      }}
    >
      <span
        style={{
          left: `${(cursor().x / width) * 100}%`,
          top: `${(cursor().y / height) * 100}%`,
        }}
      >
        <span
          aria-live="polite"
          style={{
            transform: `translate(${cursor().x > width / 2 ? 'calc(-100% - .5rem)' : '.5rem'}, ${cursor().y > height / 2 ? 'calc(-100% - .5rem)' : '.5rem'})`,
          }}
        >
          X {cursor().x}, Y {cursor().y}
        </span>
      </span>
    </button>
  );
};
