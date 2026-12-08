export type UpdateMessageKey =
  | 'updates.apkChecksumMismatch'
  | 'updates.apkIncompatible'
  | 'updates.apkMissing'
  | 'updates.apkSignatureMismatch'
  | 'updates.couldNotGetTheInstalledGithomeVersion'
  | 'updates.couldNotUpdateGithomeCheckYourConnection'
  | 'updates.desktopFetchFailed'
  | 'updates.desktopInstallFailed'
  | 'updates.desktopManualRelease'
  | 'updates.desktopPackagedOnly'
  | 'updates.downgradeFetchFailed'
  | 'updates.downloadFailed'
  | 'updates.installIncomplete'
  | 'updates.installPermissionRequired'
  | 'updates.installerAlreadyOpen'
  | 'updates.installerOpenFailed'
  | 'updates.installersForTheNewVersionAreAvailable'
  | 'updates.invalidApk'
  | 'updates.noPreviousRelease'
  | 'updates.thisReleaseDoesNotHaveAnApk';

export type AppUpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'installing'
  | 'current'
  | 'error'
  | 'manual';

export interface AppUpdateState {
  status: AppUpdateStatus;
  version: string;
  nextVersion?: string;
  canDowngrade?: boolean;
  isDowngrade?: boolean;
  progress?: number;
  messageKey?: UpdateMessageKey;
}

export interface AppUpdateApi {
  getState(): Promise<AppUpdateState>;
  check(): Promise<void>;
  listRollbackVersions(): Promise<string[]>;
  downgrade(version: string): Promise<void>;
  download(): Promise<void>;
  install(): Promise<void>;
  subscribe(listener: (state: AppUpdateState) => void): () => void;
}
