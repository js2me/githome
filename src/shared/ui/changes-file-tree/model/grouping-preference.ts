import { action, observable } from '@xmob/core';

const storageKey = 'githome:changes-file-tree:group-by-category';

const readGrouping = () => {
  try {
    return globalThis.localStorage?.getItem(storageKey) === 'true';
  } catch {
    return false;
  }
};

export const changesTreeGrouping = observable.box(readGrouping());

export const toggleChangesTreeGrouping = action(() => {
  const enabled = !changesTreeGrouping.get();
  changesTreeGrouping.set(enabled);
  try {
    globalThis.localStorage?.setItem(storageKey, String(enabled));
  } catch {
    // Keep the preference in memory when storage is unavailable.
  }
});
