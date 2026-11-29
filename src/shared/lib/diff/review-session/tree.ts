import { actionBound, type ObservableSet, observable } from 'mobx';
import {
  type ChangeFileCategory,
  changeFileCategories,
} from '@/shared/lib/file-tree/change-file-category';

const loadHiddenCategories = (key: string | undefined) => {
  try {
    if (!key) return [];
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(saved)
      ? changeFileCategories.filter((category) => saved.includes(category))
      : [];
  } catch {
    return [];
  }
};

export class ReviewFileTreeState {
  readonly collapsedPaths = observable.set<string>();
  private readonly hidden: ObservableSet<ChangeFileCategory>;
  private readonly visibilityStorageKey?: string;
  @observable accessor searchQuery = '';
  restoringScroll = false;

  constructor(reviewId?: string) {
    this.visibilityStorageKey = reviewId
      ? `githome:changes-file-tree:hidden-categories:${reviewId}`
      : undefined;
    this.hidden = observable.set(
      loadHiddenCategories(this.visibilityStorageKey),
    );
  }

  get hiddenCategories(): ReadonlySet<ChangeFileCategory> {
    return this.hidden;
  }

  @actionBound toggleCategory(category: ChangeFileCategory) {
    const categories = this.hidden;
    if (!categories.delete(category)) categories.add(category);

    const key = this.visibilityStorageKey;
    if (!key) return;
    try {
      if (categories.size)
        localStorage.setItem(key, JSON.stringify([...categories]));
      else localStorage.removeItem(key);
    } catch {
      // The selection still works in memory when storage is unavailable.
    }
  }

  setRestoringScroll = (restoring: boolean) => {
    this.restoringScroll = restoring;
  };
}
