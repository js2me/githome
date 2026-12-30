import { actionBound, runInAction } from '@xmob/core';
import { VM } from '@/shared/lib/view-models/vm';
import {
  type DraftNoteActions,
  DraftNoteForm,
} from '@/shared/ui/add-to-review/model/draft';

export class MergeRequestCommentFormVM extends VM<{
  projectId: number;
  draft: { generalDraft: string };
  canComment: boolean;
  draftReview?: DraftNoteActions;
  isSubmitting: boolean;
  submitError: string | null;
  onSubmit: (body: string) => Promise<boolean>;
  onClearSubmitError: () => void;
}> {
  readonly review = new DraftNoteForm(() => this.payload.draftReview);

  get canSubmit() {
    return (
      this.payload.canComment &&
      !this.payload.isSubmitting &&
      !this.review.blocked &&
      !!this.body.trim()
    );
  }

  get body() {
    return this.payload.draft.generalDraft;
  }

  @actionBound
  change(body: string) {
    this.payload.draft.generalDraft = body;
    this.review.clearError();
    if (this.payload.submitError) this.payload.onClearSubmitError();
  }

  @actionBound
  async submit(asDraft = false) {
    if (!this.canSubmit) return;
    const { draft } = this.payload;
    const body = draft.generalDraft;
    this.review.clearError();
    if (this.payload.submitError) this.payload.onClearSubmitError();
    const ok = asDraft
      ? await this.review.save((actions) => actions.addGeneral(body))
      : await this.payload.onSubmit(body);
    if (ok && draft.generalDraft === body) {
      runInAction(() => {
        draft.generalDraft = '';
      });
    }
  }
}
