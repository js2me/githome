import { actionBound, computed, observable, reaction } from '@xmob/core';
import type {
  GitLabDiscussionDC,
  GitLabNoteDC,
  GitLabNotePositionDC,
} from '@/shared/api/gitlab';
import type { ReplyDraft } from '@/shared/lib/diff/review-session/replies';
import { isDiscussionResolved } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { DiscussionNoteEditor } from '@/shared/lib/gitlab/discussions/discussion-note-editor';
import { getLocale } from '@/shared/lib/i18n';
import { readReviewNote } from '@/shared/lib/reviewed-files/note';
import { VM } from '@/shared/lib/view-models/vm';
import type { DraftNoteActions } from '@/shared/ui/add-to-review/model/draft';
import type { DiffThreadVersionHintInfo } from '@/shared/ui/git-diff/model/discussion-rows';
import type { GitlabMarkdownScope } from '@/shared/ui/gitlab-markdown/model/vm';
import type { DiscussionScrollTarget } from './changes/reviewed-files/discussion-cursor';
import type { MergeRequestDiscussionDiffs } from './discussions/discussion-diffs';

export const getDiscussionPosition = (discussion: GitLabDiscussionDC) =>
  discussion.notes.find((note) => !note.system && note.position)?.position ??
  null;

export function canStartThread(discussion: GitLabDiscussionDC) {
  const note = discussion.notes[0];
  return (
    discussion.individual_note &&
    discussion.notes.length === 1 &&
    Boolean(discussion.id.trim()) &&
    !note.system &&
    !note.position &&
    (!note.type || note.type === 'Note') &&
    !readReviewNote(note.body)
  );
}

export const formatDiscussionDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(getLocale(), {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
};

interface NoteActions {
  currentUserId?: number | null;
  onUpdateDiscussionNote?: (
    discussionId: string,
    noteId: number,
    body: string,
  ) => Promise<boolean>;
  onDeleteDiscussionNote?: (
    discussionId: string,
    noteId: number,
  ) => Promise<boolean>;
  updatingNoteKey?: string | null;
  deletingNoteKey?: string | null;
  updateNoteError?: string | null;
  deleteNoteErrorKey?: string | null;
  deleteNoteError?: string | null;
  onClearUpdateNoteError?: () => void;
  onClearDeleteNoteError?: () => void;
}

interface DiscussionNoteProps extends NoteActions {
  markdownScope: GitlabMarkdownScope;
  discussionId: string;
  showAvatar: boolean;
  note: GitLabNoteDC;
  onStartReply?: () => void;
}

export class DiscussionNoteVM extends VM<DiscussionNoteProps> {
  readonly editor = new DiscussionNoteEditor(
    () => this.payload,
    this.unmountSignal,
  );
}

export interface DiscussionsProps extends NoteActions {
  draftReview?: DraftNoteActions;
  replyDraft: (discussionId: string) => ReplyDraft;
  markdownScope: GitlabMarkdownScope;
  mergeRequestUrl?: string;
  getNoteVersionHint: (
    note: GitLabNoteDC,
    position: GitLabNotePositionDC,
  ) => DiffThreadVersionHintInfo | undefined;
  getDiffContext: (
    position: GitLabNotePositionDC,
  ) => ReturnType<MergeRequestDiscussionDiffs['forPosition']>;
  onOpenFile: (file: string, version: number | null) => void;
  onResolveDiscussion: (discussionId: string, resolved: boolean) => void;
  resolvingDiscussionId: string | null;
  onReplyDiscussion?: (discussionId: string, body: string) => Promise<boolean>;
  replyingDiscussionId: string;
  replyErrorDiscussionId: string;
  replyError: string | null;
  onClearReplyError: () => void;
}

export class DiscussionThreadVM extends VM<
  DiscussionsProps & {
    discussion: GitLabDiscussionDC;
    scrollTarget?: DiscussionScrollTarget;
  }
> {
  @observable private accessor expansionOverride: boolean | undefined =
    undefined;
  private restoreToggleFocus = false;

  get draft() {
    return this.payload.replyDraft(this.payload.discussion.id);
  }

  get startingThread() {
    return this.draft.openInDiscussion;
  }

  @actionBound startThread() {
    this.draft.openInDiscussion = true;
  }

  @actionBound closeReply() {
    this.draft.openInDiscussion = false;
  }

  @computed get expanded() {
    return this.expansionOverride ?? !this.resolved;
  }

  @computed
  get resolved() {
    return isDiscussionResolved(this.payload.discussion);
  }

  protected override willMount() {
    reaction(
      () => this.resolved,
      () => {
        this.expansionOverride = undefined;
      },
      { signal: this.unmountSignal },
    );
    reaction(
      () => this.payload.scrollTarget,
      (target) => {
        if (target) this.expansionOverride = true;
      },
      { signal: this.unmountSignal, fireImmediately: true },
    );
  }

  readonly setToggleRef = (button: HTMLButtonElement | null) => {
    if (button && this.restoreToggleFocus) {
      this.restoreToggleFocus = false;
      button.focus({ preventScroll: true });
    }
  };

  @actionBound
  toggle({ currentTarget }: { currentTarget: HTMLButtonElement }) {
    this.restoreToggleFocus =
      this.resolved && currentTarget === document.activeElement;
    this.toggleFromLine();
  }

  @actionBound
  toggleFromLine() {
    this.expansionOverride = !this.expanded;
  }
}
