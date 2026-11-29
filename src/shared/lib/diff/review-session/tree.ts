import { observable } from 'mobx';
import type { ChangeFileCategory } from '@/shared/lib/file-tree/change-file-category';

export class ReviewFileTreeState {
  readonly collapsedPaths = observable.set<string>();
  readonly hiddenCategories = observable.set<ChangeFileCategory>();
  @observable accessor searchQuery = '';
  restoringScroll = false;

  setRestoringScroll = (restoring: boolean) => {
    this.restoringScroll = restoring;
  };
}
