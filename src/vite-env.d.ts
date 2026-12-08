/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ELECTRON: boolean;
  readonly VITE_APP_VERSION: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface GithomeDesktopApi {
  platform: NodeJS.Platform;
  subscribeToSwipe?: (listener: (direction: -1 | 1) => void) => () => void;
  systemLinks?: import('./shared/lib/system-links/types').SystemLinksApi;
  updates: import('./shared/lib/app-update/types').AppUpdateApi;
}

interface Window {
  githomeDesktop?: GithomeDesktopApi;
}
