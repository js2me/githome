import '@/app/bootstrap/base';
import { createRoot } from 'react-dom/client';
import { App } from '@/app';
import { AppWorkspace } from '@/app/model/app-workspace';
import '@/app/styles.css';
import { connectHistoryShortcuts } from '@/shared/lib/navigation/history-shortcuts';
import { syntaxHighlighter } from '@/shared/lib/syntax-highlight/syntax-highlighter';

syntaxHighlighter.preload();

const workspace = new AppWorkspace();
const disconnectHistoryShortcuts = connectHistoryShortcuts(
  window,
  (direction) => {
    workspace.navigation.mergeRequests.rememberReviewPosition();
    workspace.history.go(direction);
  },
);
import.meta.hot?.dispose(disconnectHistoryShortcuts);

createRoot(document.getElementById('root')!).render(
  <App globals={workspace} />,
);
