import type { JSX } from 'solid-js';
import { ArrowLeft, ArrowRight } from '@/shared/lib/solid/icons';
import type { HistoryGestureFeedback } from '../../model/history-gesture-feedback';
import './history-gesture-indicator.css';
export const HistoryGestureIndicator = ({
  model,
}: {
  model: HistoryGestureFeedback;
}) => {
  return (
    <>
      {(() => {
        if (!model.preview) return null;
        const { direction, progress, committed } = model.preview;
        const Icon = direction === -1 ? ArrowLeft : ArrowRight;
        return (
          <div
            aria-hidden="true"
            class="history-gesture-indicator"
            data-direction={direction === -1 ? 'back' : 'forward'}
            data-committed={committed}
            style={
              {
                '--history-gesture-shift': `${direction * (1 - progress) * 16}px`,
                opacity: 0.55 + 0.45 * progress,
              } as JSX.CSSProperties
            }
          >
            <Icon className="size-5" />
          </div>
        );
      })()}
    </>
  );
};
