import '@/app/bootstrap/base';
import { createRoot } from 'react-dom/client';
import { App } from '@/app';
import { AppWorkspace } from '@/app/model/app-workspace';
import '@/app/styles.css';
import { connectHistoryGestures } from '@/shared/lib/navigation/history-gestures';
import { connectHistoryShortcuts } from '@/shared/lib/navigation/history-shortcuts';
import { syntaxHighlighter } from '@/shared/lib/syntax-highlight/syntax-highlighter';

syntaxHighlighter.preload();

const workspace = new AppWorkspace();
const navigateHistory = (direction: -1 | 1) => {
  workspace.navigation.mergeRequests.rememberReviewPosition();
  workspace.history.go(direction);
};
const disconnectHistoryShortcuts = connectHistoryShortcuts(
  window,
  navigateHistory,
);
// Browsers and mobile OSes already provide their own history gestures.
const disconnectHistoryGestures = window.githomeDesktop
  ? connectHistoryGestures(window, navigateHistory)
  : undefined;
import.meta.hot?.dispose(() => {
  disconnectHistoryShortcuts();
  disconnectHistoryGestures?.();
});

createRoot(document.getElementById('root')!).render(
  <App globals={workspace} />,
);
