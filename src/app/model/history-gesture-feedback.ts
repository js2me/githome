import { actionBound, observableRef } from '@xmob/core';
import type { HistoryGesturePreview } from '@/shared/lib/navigation/history-gestures';

export class HistoryGestureFeedback {
  @observableRef accessor preview: HistoryGesturePreview | null = null;

  @actionBound setPreview(preview: HistoryGesturePreview | null) {
    this.preview = preview;
  }

  canNavigate(direction: -1 | 1) {
    const { navigation } = window as Window & {
      navigation?: { canGoBack: boolean; canGoForward: boolean };
    };
    if (!navigation) return true;
    return direction === -1 ? navigation.canGoBack : navigation.canGoForward;
  }
}
