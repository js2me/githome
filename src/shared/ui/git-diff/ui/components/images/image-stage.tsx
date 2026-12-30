import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { ElementEvent } from '@/shared/lib/solid/dom';
import {
  comparisonSize,
  type ImageComparison,
} from '../../../model/images/comparison';

export const ImageStage = (props: {
  comparison: ImageComparison;
  canPan?: boolean;
}) => {
  const bounds = () => comparisonSize(props.comparison.pair, 'swipe');
  const move = (event: ElementEvent<PointerEvent, HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    props.comparison.onPosition((100 * (event.clientX - left)) / width);
  };
  const exposed = () => {
    // A partially covered image must not count towards automatic review.
    if (
      props.comparison.mode === 'difference' ||
      props.comparison.mode === 'split'
    )
      return;
    if (props.comparison.position === 100) return 'before';
    if (props.comparison.position === 0) return 'after';
  };
  return (
    <div
      class="diff-image-stage"
      data-image-stage={props.comparison.mode}
      data-can-pan={props.canPan ? '' : undefined}
      data-diff-review-unit={exposed()}
      style={{
        '--image-ratio': bounds().width / bounds().height,
        '--image-max-width': `${bounds().width}px`,
        '--image-position': `${props.comparison.position}%`,
      }}
      onPointerDown={(event) => {
        if (
          props.comparison.mode !== 'swipe' ||
          event.button !== 0 ||
          !event.isPrimary
        )
          return;
        if (
          props.canPan &&
          !(event.target as Element).closest('[data-image-grip]')
        )
          return;
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        move(event);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) move(event);
      }}
    >
      <For each={['after', 'before'] as const}>
        {(side) => {
          const image = () => props.comparison.pair[side];
          return (
            <div class="diff-image-layer diff-image-grid" data-layer={side}>
              <img
                alt={`${t(side === 'before' ? 'diff.before' : 'diff.after')} — ${image().path}`}
                src={image().url}
                draggable={false}
                style={{
                  width: `${(image().width / bounds().width) * 100}%`,
                  height: `${(image().height / bounds().height) * 100}%`,
                }}
              />
            </div>
          );
        }}
      </For>
      <Show when={props.comparison.mode === 'swipe'}>
        <span aria-hidden="true" data-image-grip>
          <span>‹ ›</span>
        </span>
      </Show>
    </div>
  );
};
