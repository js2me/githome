interface StartupWindow {
  once(event: 'ready-to-show', listener: () => void): unknown;
  removeListener(event: 'ready-to-show', listener: () => void): unknown;
  loadURL(url: string): Promise<void>;
  isDestroyed(): boolean;
  isVisible(): boolean;
  show(): void;
}

export async function showOnLoad(window: StartupWindow, url: string) {
  let shown = false;
  const show = () => {
    if (shown || window.isDestroyed()) return;
    shown = true;
    if (!window.isVisible()) window.show();
  };

  window.once('ready-to-show', show);
  try {
    await window.loadURL(url);
    // Wayland can leave a hidden window waiting for its first paint even
    // after the renderer has loaded. Do not keep a usable window hidden.
    show();
  } finally {
    if (!window.isDestroyed()) window.removeListener('ready-to-show', show);
  }
}
