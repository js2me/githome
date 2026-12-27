import { action, observable } from '@xmob/core';
import {
  type ChangeFileCategory,
  isCustomFileCategory,
  isPresetFileCategory,
} from '@/shared/lib/file-tree/change-file-category';

const visibilityStorageKey = 'githome:changes-file-tree:hidden-categories';

const parseHiddenCategories = (value: string | null | undefined) => {
  try {
    const saved: unknown = JSON.parse(value ?? '[]');
    return Array.isArray(saved)
      ? saved.filter(
          (category): category is ChangeFileCategory =>
            isPresetFileCategory(category) || isCustomFileCategory(category),
        )
      : [];
  } catch {
    return [];
  }
};

const hiddenCategories = observable.set<ChangeFileCategory>();
const syncHiddenCategories = action(() => {
  try {
    const value = globalThis.localStorage?.getItem(visibilityStorageKey);
    if (value !== undefined)
      hiddenCategories.replace(parseHiddenCategories(value));
  } catch {
    // Keep the in-memory preference when storage is unavailable.
  }
});

syncHiddenCategories();

globalThis.addEventListener?.('storage', (event) => {
  if (event.key === visibilityStorageKey || event.key === null)
    syncHiddenCategories();
});

const toggleCategory = action((category: ChangeFileCategory) => {
  if (!hiddenCategories.delete(category)) hiddenCategories.add(category);
  try {
    globalThis.localStorage?.setItem(
      visibilityStorageKey,
      JSON.stringify([...hiddenCategories]),
    );
  } catch {
    // The selection still works in memory when storage is unavailable.
  }
});

export class ReviewFileTreeState {
  readonly collapsedPaths = observable.set<string>();
  readonly hiddenCategories: ReadonlySet<ChangeFileCategory> = hiddenCategories;
  readonly toggleCategory = toggleCategory;
  @observable accessor searchQuery = '';
  restoringScroll = false;

  setRestoringScroll = (restoring: boolean) => {
    this.restoringScroll = restoring;
  };
}
