import type { DraftNoteActions } from '@/shared/ui/add-to-review/model/draft';
import type { MrInfoModel } from '../../mr-info';

export function draftNoteActions(
  info: MrInfoModel,
  revision?: string,
): DraftNoteActions {
  const review = info.draftReview;
  return {
    get available() {
      return (
        review.available &&
        !info.gitDiff.showingPreviousDiff &&
        (revision === undefined ||
          (info.selectedDiffVersionId === null &&
            info.gitDiff.revision === revision &&
            !!info.detailView?.canCommentOnDiff))
      );
    },
    get saving() {
      return review.saving;
    },
    get error() {
      return review.error;
    },
    clearError: review.clearError,
    addGeneral: review.addGeneral,
    addDiff: review.addDiff,
    addReply: review.addReply,
    viewReply: review.viewReply,
    canResolveReply: review.canResolveReply,
  };
}
