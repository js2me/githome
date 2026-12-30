import { actionBound, observable, runInAction } from '@xmob/core';
import type { CreateDiffCommentInput } from '@/shared/api/forge/review-contracts';
import { t } from '@/shared/lib/i18n';

// Optional capabilities of the current MR. Other review providers do not
// supply these actions, and continue to post comments directly.
export interface DraftNoteActions {
  readonly available: boolean;
  readonly saving: boolean;
  readonly error: string;
  clearError: () => void;
  addGeneral: (body: string) => Promise<boolean>;
  addDiff: (input: CreateDiffCommentInput) => Promise<boolean>;
  addReply: (
    discussionId: string,
    body: string,
    resolve?: boolean,
  ) => Promise<boolean>;
  canResolveReply?: (discussionId: string) => boolean;
  viewReply?: (discussionId: string) => (() => void) | undefined;
}

// Error and progress belong to the initiating editor, even with several
// open threads. The shared saving flag prevents simultaneous submissions.
export class DraftNoteForm {
  @observable accessor pending = false;
  @observable accessor error = '';
  @observable accessor uploading = false;

  constructor(private readonly actions: () => DraftNoteActions | undefined) {}

  get visible() {
    return !!this.actions()?.available;
  }

  get saving() {
    return this.pending || !!this.actions()?.saving;
  }

  get blocked() {
    return this.saving || this.uploading;
  }

  @actionBound setUploading(value: boolean) {
    this.uploading = value;
  }

  viewReply(id: string) {
    return this.actions()?.viewReply?.(id);
  }

  canResolveReply(id: string) {
    return !!this.actions()?.canResolveReply?.(id);
  }

  saveReply(id: string, body: string, resolve: boolean) {
    if (this.viewReply(id) || (resolve && !this.canResolveReply(id)))
      return Promise.resolve(false);
    return this.save((actions) =>
      resolve ? actions.addReply(id, body, true) : actions.addReply(id, body),
    );
  }

  @actionBound clearError() {
    if (!this.error) return;
    const actions = this.actions();
    if (actions?.error === this.error) actions.clearError();
    this.error = '';
  }

  @actionBound async save(
    send: (actions: DraftNoteActions) => Promise<boolean>,
  ) {
    const actions = this.actions();
    if (!actions?.available || this.blocked) return false;
    this.clearError();
    this.pending = true;
    let saved = false;
    try {
      saved = await send(actions);
      return saved;
    } catch {
      return false;
    } finally {
      runInAction(() => {
        this.pending = false;
        if (!saved) this.error = actions.error || t('draftNote.saveError');
      });
    }
  }
}
