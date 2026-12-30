import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { requestAppBack } from '@/shared/lib/navigation/app-back';
import type { AppWorkspace } from './app-workspace';

export function requestDialogClose(dialog: HTMLDialogElement) {
  if (typeof dialog.requestClose === 'function') {
    dialog.requestClose();
  } else if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) {
    dialog.close();
  }
}

export function connectAndroidBack(workspace: AppWorkspace) {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android')
    return;

  const listener = App.addListener('backButton', ({ canGoBack }) => {
    const lastDialog = (selector: string) =>
      [...document.querySelectorAll<HTMLDialogElement>(selector)].at(-1);
    const dialog = lastDialog('dialog:modal') ?? lastDialog('dialog[open]');
    if (dialog) {
      requestDialogClose(dialog);
      return;
    }

    if (requestAppBack()) return;

    const { routes, stores, navigation, history } = workspace;
    if (canGoBack) {
      navigation.tabState.rememberPosition();
      history.go(-1);
      return;
    }

    // Deep links can start at a detail page without a history entry.
    const projectId = routes.mergeRequest.params?.projectId;
    const accountId = stores.settings.activeSession?.id;
    const options = {
      replace: true,
      mergeQuery: false,
      query: accountId ? accountQuery(accountId) : {},
    };
    if (routes.mergeRequest.isOpened && projectId) {
      navigation.tabState.rememberPosition();
      void routes.mergeRequests.open({ projectId }, options);
    } else if (!routes.home.isOpened) {
      navigation.tabState.rememberPosition();
      void routes.home.open(undefined, options);
    } else {
      void App.minimizeApp();
    }
  });

  return () => void listener.then((handle) => handle.remove());
}
