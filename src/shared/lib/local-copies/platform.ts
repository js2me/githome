import { Capacitor, registerPlugin } from '@capacitor/core';
import type { LocalCloneRequest, LocalCloningApi } from './clone';
import type {
  LocalChange,
  LocalCheckout,
  LocalCopiesApi,
  LocalCopyScope,
} from './types';

interface AndroidLocalGit {
  getDirectory(): ReturnType<LocalCloningApi['getDirectory']>;
  chooseDirectory(): ReturnType<LocalCloningApi['chooseDirectory']>;
  cloneRepository(
    request: LocalCloneRequest,
  ): ReturnType<LocalCloningApi['clone']>;
  chooseCopy(scope: LocalCopyScope): ReturnType<LocalCopiesApi['choose']>;
  listCopies(scope: LocalCopyScope): ReturnType<LocalCopiesApi['list']>;
  rememberCopy(args: { id: string }): ReturnType<LocalCopiesApi['remember']>;
  forgetCopy(args: { id: string }): ReturnType<LocalCopiesApi['forget']>;
  inspectCopy(args: { id: string }): ReturnType<LocalCopiesApi['inspect']>;
  listFiles(args: { id: string }): ReturnType<LocalCopiesApi['files']>;
  readFile(args: {
    id: string;
    path: string;
  }): ReturnType<LocalCopiesApi['readFile']>;
  listChanges(args: { id: string }): ReturnType<LocalCopiesApi['changes']>;
  readDiff(args: {
    id: string;
    change: LocalChange;
    checkout: LocalCheckout;
  }): ReturnType<LocalCopiesApi['diff']>;
}

const android = registerPlugin<AndroidLocalGit>('LocalGit');

export const usesAndroidLocalGit = () =>
  Capacitor.getPlatform() === 'android' &&
  Capacitor.isNativePlatform() &&
  Capacitor.isPluginAvailable('LocalGit');

const androidCopies: LocalCopiesApi = {
  choose: (scope) => android.chooseCopy(scope),
  remember: (id) => android.rememberCopy({ id }),
  forget: (id) => android.forgetCopy({ id }),
  list: (scope) => android.listCopies(scope),
  inspect: (id) => android.inspectCopy({ id }),
  files: (id) => android.listFiles({ id }),
  readFile: (id, path) => android.readFile({ id, path }),
  changes: (id) => android.listChanges({ id }),
  diff: (id, change, checkout) => android.readDiff({ id, change, checkout }),
};

const androidCloning: LocalCloningApi = {
  getDirectory: () => android.getDirectory(),
  chooseDirectory: () => android.chooseDirectory(),
  clone: (request) => android.cloneRepository(request),
};

export const localCopiesApi = () =>
  usesAndroidLocalGit() ? androidCopies : window.githomeDesktop?.localCopies;

export const localCloningApi = () =>
  usesAndroidLocalGit() ? androidCloning : window.githomeDesktop?.localCloning;

export function listenForLocalGitRefresh(
  refresh: () => void,
  signal: AbortSignal,
) {
  window.addEventListener('focus', refresh, { signal });
  if (usesAndroidLocalGit()) {
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.visibilityState === 'visible') refresh();
      },
      { signal },
    );
  }
}
