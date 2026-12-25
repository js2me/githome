import { type JSX, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { ArrowLeft, ArrowRight } from '@/shared/lib/solid/icons';
import type { HistoryGestureFeedback } from '../../model/history-gesture-feedback';
import './history-gesture-indicator.css';
export const HistoryGestureIndicator = ({
  model,
}: {
  model: HistoryGestureFeedback;
}) => {
  return (
    <Show when={model.preview}>
      {(preview) => (
        <div
          aria-hidden="true"
          class="history-gesture-indicator"
          data-direction={preview().direction === -1 ? 'back' : 'forward'}
          data-committed={preview().committed}
          style={
            {
              '--history-gesture-shift': `${preview().direction * (1 - preview().progress) * 16}px`,
              opacity: 0.55 + 0.45 * preview().progress,
            } as JSX.CSSProperties
          }
        >
          <Dynamic
            component={preview().direction === -1 ? ArrowLeft : ArrowRight}
            className="size-5"
          />
        </div>
      )}
    </Show>
  );
};
