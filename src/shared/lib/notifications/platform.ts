import {
  Capacitor,
  type PluginListenerHandle,
  registerPlugin,
} from '@capacitor/core';
import type {
  DesktopNotifications,
  NotificationMessage,
  NotificationState,
  NotificationTarget,
} from './contracts';

export interface AndroidWatch {
  subscription: string;
  gitlabUrl: string;
  token: string;
}

export interface AndroidNotifications {
  getState(): Promise<NotificationState>;
  check(): Promise<void>;
  allow(): Promise<NotificationState>;
  settings(): Promise<void>;
  show(message: NotificationMessage): Promise<void>;
  sync(options: {
    items: AndroidWatch[];
    labels: Record<string, string>;
  }): Promise<NotificationState>;
  setFast(options: { enabled: boolean }): Promise<NotificationState>;
  addListener(
    ...args:
      | [event: 'open', handler: (target: NotificationTarget) => void]
      | [event: 'fastStopped', handler: () => void]
  ): Promise<PluginListenerHandle>;
}

export type NotificationPlatform =
  | { kind: 'android'; api: AndroidNotifications }
  | { kind: 'desktop'; api: DesktopNotifications };

export function notificationPlatform(): NotificationPlatform | undefined {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android')
    return {
      kind: 'android',
      api: registerPlugin<AndroidNotifications>('GitHomeNotifications'),
    };
  const desktop = globalThis.window?.githomeDesktop?.notifications;
  if (desktop) return { kind: 'desktop', api: desktop };
}
