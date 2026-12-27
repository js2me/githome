import { actionBound, runInAction } from '@xmob/core';
import { VM } from '@/shared/lib/view-models/vm';

export class MergeRequestCommentFormVM extends VM<{
  projectId: number;
  draft: { generalDraft: string };
  canComment: boolean;
  isSubmitting: boolean;
  submitError: string | null;
  onSubmit: (body: string) => Promise<boolean>;
  onClearSubmitError: () => void;
}> {
  get body() {
    return this.payload.draft.generalDraft;
  }

  @actionBound
  change(body: string) {
    this.payload.draft.generalDraft = body;
    if (this.payload.submitError) this.payload.onClearSubmitError();
  }

  @actionBound
  async submit() {
    const { draft } = this.payload;
    const body = draft.generalDraft;
    const ok = await this.payload.onSubmit(body);
    if (ok && draft.generalDraft === body) {
      runInAction(() => {
        draft.generalDraft = '';
      });
    }
  }
}
