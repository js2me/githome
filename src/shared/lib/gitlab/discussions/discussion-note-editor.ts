import {
  actionBound,
  computed,
  observable,
  runInAction,
  untracked,
} from '@xmob/core';
import type { GitLabNoteDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import { getDiscussionNoteKey } from './note-permissions';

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

class NoteEdit {
  @observable accessor isEditing = false;
  @observable accessor body = '';
  revision = 0;
  sending = false;
}

// Query refreshes can replace a row before its save resolves. Keep one
// draft per note for the lifetime of this diff, independent of row mounts.
export class DiscussionNoteEdits {
  private readonly edits = new Map<string, NoteEdit>();

  forNote(discussionId: string, noteId: number) {
    const key = getDiscussionNoteKey(discussionId, noteId);
    let edit = this.edits.get(key);
    if (!edit) {
      edit = new NoteEdit();
      this.edits.set(key, edit);
    }
    return edit;
  }
}

export class DiscussionNoteEditor {
  private readonly local = new NoteEdit();

  @computed private get edit() {
    if (!this.shared) return this.local;
    const { discussionId, note } = this.actions();
    return this.shared.forNote(discussionId, note.id);
  }

  get isEditing() {
    return this.edit.isEditing;
  }

  @computed get initialEditBody() {
    // The textarea owns live input. Only seed it when editing starts.
    return this.isEditing ? untracked(() => this.edit.body) : '';
  }

  @computed get hasEditBody() {
    return Boolean(this.edit.body.trim());
  }

  constructor(
    private readonly actions: () => DiscussionNoteActions,
    private readonly signal: AbortSignal,
    private readonly shared?: DiscussionNoteEdits,
  ) {}

  @actionBound
  start() {
    const { note, onClearUpdateNoteError } = this.actions();
    this.edit.revision++;
    this.edit.body = note.body;
    this.edit.isEditing = true;
    onClearUpdateNoteError?.();
  }

  @actionBound
  cancel() {
    this.edit.revision++;
    this.edit.isEditing = false;
    this.edit.body = '';
    this.actions().onClearUpdateNoteError?.();
  }

  @actionBound
  changeBody(body: string) {
    if (this.edit.body !== body) this.edit.revision++;
    this.edit.body = body;
    const { updateNoteError, onClearUpdateNoteError } = this.actions();
    if (updateNoteError) onClearUpdateNoteError?.();
  }

  @actionBound
  async save() {
    const { note, discussionId, onUpdateDiscussionNote } = this.actions();
    const edit = this.edit;
    if (
      !edit.isEditing ||
      edit.sending ||
      !this.hasEditBody ||
      !onUpdateDiscussionNote
    )
      return;
    const revision = edit.revision;
    edit.sending = true;
    try {
      const saved = await onUpdateDiscussionNote(
        discussionId,
        note.id,
        edit.body,
      );
      if (!saved || edit.revision !== revision) return;
      if (!this.shared) {
        if (this.signal.aborted) return;
        const current = this.actions();
        if (
          current.note.id !== note.id ||
          current.discussionId !== discussionId
        )
          return;
      }
      runInAction(() => {
        edit.isEditing = false;
        edit.body = '';
      });
    } finally {
      edit.sending = false;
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
