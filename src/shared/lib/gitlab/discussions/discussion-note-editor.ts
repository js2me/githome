import {
  actionBound,
  computed,
  observable,
  runInAction,
  untracked,
} from '@xmob/core';
import type { GitLabNoteDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';

interface DiscussionNoteActions {
  note: GitLabNoteDC;
  discussionId: string;
  onUpdateDiscussionNote?: (
    discussionId: string,
    noteId: number,
    body: string,
  ) => Promise<boolean>;
  onDeleteDiscussionNote?: (
    discussionId: string,
    noteId: number,
  ) => Promise<boolean>;
  onClearUpdateNoteError?: () => void;
  onClearDeleteNoteError?: () => void;
  updateNoteError?: string | null;
}

export class DiscussionNoteEditor {
  @observable accessor isEditing = false;
  @observable private accessor editBody = '';

  @computed get initialEditBody() {
    // The textarea owns live input. Only seed it when editing starts.
    return this.isEditing ? untracked(() => this.editBody) : '';
  }

  @computed get hasEditBody() {
    return Boolean(this.editBody.trim());
  }

  constructor(
    private readonly actions: () => DiscussionNoteActions,
    private readonly signal: AbortSignal,
  ) {}

  @actionBound
  start() {
    const { note, onClearUpdateNoteError } = this.actions();
    this.editBody = note.body;
    this.isEditing = true;
    onClearUpdateNoteError?.();
  }

  @actionBound
  cancel() {
    this.isEditing = false;
    this.actions().onClearUpdateNoteError?.();
  }

  @actionBound
  changeBody(body: string) {
    this.editBody = body;
    const { updateNoteError, onClearUpdateNoteError } = this.actions();
    if (updateNoteError) onClearUpdateNoteError?.();
  }

  @actionBound
  async save() {
    const { note, discussionId, onUpdateDiscussionNote } = this.actions();
    const saved = await onUpdateDiscussionNote?.(
      discussionId,
      note.id,
      this.editBody,
    );
    if (!saved || this.signal.aborted) return;
    const current = this.actions();
    if (current.note.id === note.id && current.discussionId === discussionId) {
      runInAction(() => {
        this.isEditing = false;
      });
    }
  }

  @actionBound
  async remove() {
    const {
      note,
      discussionId,
      onDeleteDiscussionNote,
      onClearDeleteNoteError,
    } = this.actions();
    if (
      onDeleteDiscussionNote &&
      window.confirm(t('common.deleteThisCommentThisCannotBeUndone'))
    ) {
      onClearDeleteNoteError?.();
      await onDeleteDiscussionNote(discussionId, note.id);
    }
  }
}
