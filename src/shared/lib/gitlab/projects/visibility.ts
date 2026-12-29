import { observable, runInAction } from '@xmob/core';

const key = 'githome.showArchivedProjects';
function readPreference() {
  try {
    return globalThis.localStorage?.getItem(key) === 'true';
  } catch {
    return false;
  }
}

const preference = observable.box(readPreference());
export const showArchivedProjects = () => preference.get();
export const archiveFilter = () =>
  showArchivedProjects() ? {} : { archived: false };
export const visibleProject = (project: { archived?: boolean }) =>
  showArchivedProjects() || !project.archived;

export function setShowArchivedProjects(value: boolean) {
  try {
    globalThis.localStorage?.setItem(key, String(value));
  } catch {
    // Keep the current session usable when storage is unavailable.
  }
  runInAction(() => preference.set(value));
}
