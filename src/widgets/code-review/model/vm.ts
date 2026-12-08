import { computed, reaction } from 'mobx';
import { getDiffFileKey } from '@/shared/lib/diff/diff-search';
import { ActiveDiffFile } from '@/shared/lib/diff/navigation/active-diff-file';
import { ReviewFileTreeState } from '@/shared/lib/diff/review-session/tree';
import { getChangeCategory } from '@/shared/lib/file-tree/build-changes-tree';
import { reviewFileGroups } from '@/shared/lib/file-tree/grouping/preferences';
import {
  createReviewDiscussionIndex,
  emptyReviewDiscussionIndex,
} from '@/shared/lib/gitlab/discussions/diff-discussions';
import { VM } from '@/shared/lib/view-models/vm';
import { changesTreeGrouping } from '@/shared/ui/changes-file-tree/model/grouping-preference';
import type { CodeReviewProps } from './props';

export class CodeReviewVM extends VM<CodeReviewProps> {
  private readonly localNavigation = new ActiveDiffFile();

  private readonly localFileTreeState = new ReviewFileTreeState();

  get fileTreeState() {
    return this.payload.fileTreeState ?? this.localFileTreeState;
  }

  get hiddenCategories() {
    return this.fileTreeState.hiddenCategories;
  }

  @computed get diffDiscussionIndex() {
    const discussions = this.payload.diff?.discussions;
    return discussions?.length
      ? createReviewDiscussionIndex(discussions)
      : emptyReviewDiscussionIndex;
  }

  @computed get treeDiscussionIndex() {
    const discussions = this.payload.treeData?.discussions;
    return !discussions || discussions === this.payload.diff?.discussions
      ? this.diffDiscussionIndex
      : createReviewDiscussionIndex(discussions);
  }

  @computed get hiddenFileKeys() {
    const changes = this.payload.diff?.changes;
    if (!changes || !changesTreeGrouping.get() || !this.hiddenCategories.size)
      return undefined;

    const grouping = reviewFileGroups.grouping;
    return new Set(
      changes
        .filter((change) =>
          this.hiddenCategories.has(getChangeCategory(change, grouping)),
        )
        .map(({ old_path, new_path }) => getDiffFileKey(old_path, new_path)),
    );
  }

  get navigation() {
    return this.payload.navigation ?? this.localNavigation;
  }

  willMount() {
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
