import '@/app/bootstrap/base';
import { render } from 'solid-js/web';
import { connectAgentProxyConnections } from '@/app/bootstrap/agent-proxy-connections';
import { startOfflineCache } from '@/app/bootstrap/offline';
import { connectAndroidBack } from '@/app/model/android-back';
import { AppWorkspace } from '@/app/model/app-workspace';
import { connectNotifications } from '@/app/model/notifications/connect';
import { App } from '@/app/ui';
import '@/app/styles.css';
import { connectScheduledPlays } from '@/entities/gitlab-pipelines/model/scheduling/transport';
import { connectHistoryGestures } from '@/shared/lib/navigation/history-gestures';
import { connectHistoryShortcuts } from '@/shared/lib/navigation/history-shortcuts';
import { syntaxHighlighter } from '@/shared/lib/syntax-highlight/syntax-highlighter';
import { connectTypography } from '@/shared/lib/typography/model/font-metrics';

const disconnectTypography = connectTypography(document);
syntaxHighlighter.preload();
void startOfflineCache().then((offline) => {
  const workspace = new AppWorkspace(offline);
  const disconnectAutoClose = workspace.stores.autoClose.start();
  const disconnectNotifications = connectNotifications(workspace);
  const disconnectScheduledPlays = connectScheduledPlays(
    workspace.stores.settings,
  );
  const disconnectAgentProxy = connectAgentProxyConnections(
    workspace.stores.settings,
    window.githomeAgentProxy,
  );
  const disconnectAndroidBack = connectAndroidBack(workspace);
  const navigateHistory = (direction: -1 | 1) => {
    workspace.navigation.mergeRequests.rememberReviewPosition();
    workspace.history.go(direction);
  };
  const disconnectHistoryShortcuts = connectHistoryShortcuts(
    window,
    navigateHistory,
  );
  // The browser supplies its own trackpad gestures. Android Back uses Capacitor.
  const desktop = window.githomeDesktop;
  const historyGestureSource =
    desktop?.platform === 'linux' ? 'linux-wheel' : desktop?.subscribeToSwipe;
  const disconnectHistoryGestures = historyGestureSource
    ? connectHistoryGestures(window, navigateHistory, historyGestureSource, {
        canNavigate: (direction) =>
          workspace.historyGesture.canNavigate(direction),
        preview: workspace.historyGesture.setPreview,
      })
    : undefined;
  import.meta.hot?.dispose(() => {
    disconnectTypography();
    disconnectAutoClose();
    disconnectNotifications();
    disconnectScheduledPlays?.();
    disconnectAgentProxy?.();
    disconnectHistoryShortcuts();
    disconnectHistoryGestures?.();
    disconnectAndroidBack?.();
  });
  const dispose = render(
    () => <App globals={workspace} />,
    document.getElementById('root')!,
  );
  import.meta.hot?.dispose(dispose);
});
