import { actionBound, computed, reaction } from 'mobx';
import { getDiffFileKey } from '@/shared/lib/diff/diff-search';
import { ActiveDiffFile } from '@/shared/lib/diff/navigation/active-diff-file';
import { ReviewFileTreeState } from '@/shared/lib/diff/review-session/tree';
import { getChangeCategory } from '@/shared/lib/file-tree/build-changes-tree';
import type { ChangeFileCategory } from '@/shared/lib/file-tree/change-file-category';
import { VM } from '@/shared/lib/view-models/vm';
import { changesTreeGrouping } from '@/shared/ui/changes-file-tree/grouping-preference';
import type { CodeReviewProps } from './index';

export class CodeReviewVM extends VM<CodeReviewProps> {
  private readonly localNavigation = new ActiveDiffFile();

  private readonly localFileTreeState = new ReviewFileTreeState();

  get fileTreeState() {
    return this.payload.fileTreeState ?? this.localFileTreeState;
  }

  get hiddenCategories() {
    return this.fileTreeState.hiddenCategories;
  }

  @computed get hiddenFileKeys() {
    const changes = this.payload.diff?.changes;
    if (!changes || !changesTreeGrouping.get() || !this.hiddenCategories.size)
      return undefined;

    return new Set(
      changes
        .filter((change) =>
          this.hiddenCategories.has(getChangeCategory(change)),
        )
        .map(({ old_path, new_path }) => getDiffFileKey(old_path, new_path)),
    );
  }

  @actionBound
  toggleCategory(category: ChangeFileCategory) {
    if (!this.hiddenCategories.delete(category))
      this.hiddenCategories.add(category);
  }

  get navigation() {
    return this.payload.navigation ?? this.localNavigation;
  }

  willMount() {
    reaction(
      () => this.payload.revision,
      () => this.hiddenCategories.clear(),
      { signal: this.unmountSignal },
    );
    reaction(
      () => (this.payload.navigation ? null : this.payload.diff?.changes),
      (changes) => this.localNavigation.track(changes ?? []),
      { signal: this.unmountSignal, fireImmediately: true },
    );
  }

  willUnmount() {
    this.localNavigation.dispose();
  }
}
