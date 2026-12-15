/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ELECTRON: boolean;
  readonly VITE_APP_VERSION: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface GithomeDesktopApi {
  notifications?: import('./shared/lib/notifications/contracts').DesktopNotifications;
  localCloning?: import('./shared/lib/local-copies/clone').LocalCloningApi;
  localCopies?: import('./shared/lib/local-copies/types').LocalCopiesApi;
  platform: NodeJS.Platform;
  subscribeToSwipe?: (listener: (direction: -1 | 1) => void) => () => void;
  systemLinks?: import('./shared/lib/system-links/types').SystemLinksApi;
  updates: import('./shared/lib/app-update/types').AppUpdateApi;
}

interface Window {
  githomeDesktop?: GithomeDesktopApi;
}
