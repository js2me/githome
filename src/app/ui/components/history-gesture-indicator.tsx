import { ArrowLeft, ArrowRight } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { CSSProperties } from 'react';
import type { HistoryGestureFeedback } from '../../model/history-gesture-feedback';
import './history-gesture-indicator.css';

export const HistoryGestureIndicator = observer(
  ({ model }: { model: HistoryGestureFeedback }) => {
    const preview = model.preview;
    if (!preview) return null;
    const { direction, progress, committed } = preview;
    const Icon = direction === -1 ? ArrowLeft : ArrowRight;
    return (
      <div
        aria-hidden="true"
        className="history-gesture-indicator"
        data-direction={direction === -1 ? 'back' : 'forward'}
        data-committed={committed}
        style={
          {
            '--history-gesture-shift': `${direction * (1 - progress) * 16}px`,
            opacity: 0.55 + 0.45 * progress,
          } as CSSProperties
        }
      >
        <Icon className="size-5" />
      </div>
    );
  },
);
