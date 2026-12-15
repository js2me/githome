import {
  Capacitor,
  type PluginListenerHandle,
  registerPlugin,
} from '@capacitor/core';
import { focusManager, onlineManager } from '@tanstack/query-core';

interface NetworkStatus {
  connected: boolean;
}

interface AndroidNetwork {
  getStatus(): Promise<NetworkStatus>;
  addListener(
    event: 'change',
    listener: (status: NetworkStatus) => void,
  ): Promise<PluginListenerHandle>;
}

export function connectNetwork(retryFailedReads: () => void) {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    onlineManager.setOnline(navigator.onLine);
    return;
  }

  // Capacitor HTTP uses Android's default network. WebView can keep reporting
  // offline across a VPN switch, which would pause even the recovery requests.
  const network = registerPlugin<AndroidNetwork>('GitHomeNetwork');
  let initialPending = true;
  onlineManager.setEventListener((setOnline) => {
    let active = true;
    // Android can deliver the new network before the WebView becomes visible.
    const stopFocus = focusManager.subscribe((focused) => {
      if (focused) retryFailedReads();
    });
    const listener = network
      .addListener('change', ({ connected }) => {
        if (!active) return;
        initialPending = false;
        // A VPN can replace a working mobile network without an offline gap.
        if (connected && onlineManager.isOnline()) retryFailedReads();
        else setOnline(connected);
      })
      .catch(() => {
        // An offline snapshot without a working listener could pause reads forever.
        if (!active) return;
        initialPending = false;
        setOnline(true);
      });
    return () => {
      active = false;
      initialPending = false;
      stopFocus();
      void listener.then((handle) => handle?.remove()).catch(() => {});
    };
  });

  const ready = network
    .getStatus()
    .catch(() => ({ connected: true }))
    .then(({ connected }) => {
      if (initialPending) onlineManager.setOnline(connected);
    });
  return {
    ready,
    dispose: () => onlineManager.setEventListener(() => undefined),
  };
}
