import { For, type JSX, Show } from 'solid-js';
import type { ReviewImagePoint } from '@/shared/api/forge/review-contracts';
import { t } from '@/shared/lib/i18n';
import type { ImageAnnotations } from '../../../../model/images/notes';
import { ImagePointTarget } from './image-point-target';
import './pins.css';

const position = ({ x, y, width, height }: ReviewImagePoint) => ({
  left: `${(100 * x) / width}%`,
  top: `${(100 * y) / height}%`,
});

export const ImagePins = (props: {
  annotations: ImageAnnotations;
  style?: JSX.CSSProperties;
}) => {
  return (
    <div class="diff-image-pins" style={props.style}>
      <Show when={props.annotations.choosing}>
        <ImagePointTarget annotations={props.annotations} />
      </Show>
      <For each={props.annotations.pins}>
        {(pin) => {
          const label = () =>
            t(pin.draft ? 'diff.imagePointDraft' : 'diff.imagePointOpen', {
              number: pin.number,
              x: pin.point.x,
              y: pin.point.y,
            });
          return (
            <button
              type="button"
              disabled={props.annotations.choosing}
              aria-label={label()}
              title={label()}
              class="diff-image-pin"
              data-image-pin={pin.id}
              data-resolved={pin.resolved ? '' : undefined}
              data-pin-draft={pin.draft ? '' : undefined}
              style={position(pin.point)}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => props.annotations.reveal(pin.id)}
            >
              {pin.number}
            </button>
          );
        }}
      </For>
      <Show when={props.annotations.selected}>
        {(selected) => (
          <span
            class="diff-image-pin"
            data-image-selected
            style={position(selected())}
            aria-hidden="true"
          >
            +
          </span>
        )}
      </Show>
    </div>
  );
};
