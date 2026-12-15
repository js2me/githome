import { type BrowserWindow, ipcMain, Notification } from "electron";
import {
  isNotificationTarget,
  type NotificationMessage,
  type NotificationTarget,
} from "../../src/shared/lib/notifications/contracts";

function validate(value: unknown): NotificationMessage {
  const message = value as Partial<NotificationMessage>;
  if (
    typeof message?.title !== "string" ||
    !message.title ||
    message.title.length > 180 ||
    typeof message.body !== "string" ||
    !message.body ||
    message.body.length > 280 ||
    (message.target !== undefined && !isNotificationTarget(message.target))
  )
    throw new Error("Invalid notification");
  return { title: message.title, body: message.body, target: message.target };
}

export function setupNotifications(
  getWindow: () => BrowserWindow | null,
  getOrigin: () => string | undefined,
  activate: () => Promise<void>,
) {
  const pending: NotificationTarget[] = [];
  const displayed = new Set<Notification>();
  let generation = 0;
  const trusted = (url: string) => {
    if (!URL.canParse(url)) return false;
    const { origin, pathname } = new URL(url);
    return origin === getOrigin() && !/^\/(git|forge)-proxy\//.test(pathname);
  };

  const handlers = {
    state: () => ({ permission: Notification.isSupported() ? "available" : "unsupported" }),
    take: () => pending.splice(0),
    clear() {
      generation++;
      pending.length = 0;
      for (const notification of displayed) notification.close();
      displayed.clear();
    },
    show(value: unknown) {
      if (!Notification.isSupported()) throw new Error("Notifications unavailable");
      const { title, body, target } = validate(value);
      const created = generation;
      const notification = new Notification({ title, body });
      const release = () => displayed.delete(notification);
      notification.once("click", () => {
        release();
        if (created !== generation) return;
        if (target) pending.push(target);
        void activate().then(() => {
          const contents = getWindow()?.webContents;
          if (pending.length && contents && !contents.isDestroyed() && trusted(contents.getURL())) {
            contents.send("notifications:pending");
          }
        });
      });
      displayed.add(notification);
      // Some desktop notification daemons never report dismissal.
      if (displayed.size > 64) {
        const oldest = displayed.values().next().value;
        if (oldest) displayed.delete(oldest);
      }
      return new Promise<void>((resolve, reject) => {
        notification.once("show", () => resolve());
        notification.once("close", () => {
          release();
          resolve();
        });
        notification.once("failed", () => {
          release();
          reject(new Error("Notification delivery failed"));
        });
        notification.show();
      });
    },
  };
  for (const [name, handle] of Object.entries(handlers)) {
    ipcMain.handle(`notifications:${name}`, (event, value: unknown) => {
      const frame = event.senderFrame;
      if (
        event.sender !== getWindow()?.webContents ||
        !frame ||
        frame !== event.sender.mainFrame ||
        !trusted(frame.url)
      ) {
        throw new Error("Notifications are only available in the GitHome window");
      }
      return handle(value);
    });
  }
}
