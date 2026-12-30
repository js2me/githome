import {
  actionBound,
  computed,
  observable,
  observableRef,
  reaction,
  untracked,
} from '@xmob/core';
import { createRef } from 'yummies/mobx';
import type { CreateDiffCommentInput } from '@/shared/api/forge/review-contracts';
import type { GitLabNoteDC } from '@/shared/api/gitlab';
import type { CommentDraft } from '@/shared/lib/diff/review-session/drafts';
import { ReplyDraft } from '@/shared/lib/diff/review-session/replies';
import type { InlineDiffThread } from '@/shared/lib/gitlab/discussions/diff-discussions';
import {
  DiscussionNoteEditor,
  type DiscussionNoteEdits,
} from '@/shared/lib/gitlab/discussions/discussion-note-editor';
import { VM } from '@/shared/lib/view-models/vm';
import {
  type DraftNoteActions,
  DraftNoteForm,
} from '@/shared/ui/add-to-review/model/draft';
import type { GitlabMarkdownScope } from '@/shared/ui/gitlab-markdown/model/vm';
import { appendSuggestion } from './discussions/suggestion';

interface InlineNoteVMPayload {
  noteEdits?: DiscussionNoteEdits;
  markdownScope?: GitlabMarkdownScope;
  note: GitLabNoteDC;
  discussionId: string;
  isReply?: boolean;
  resolvedBy?: string | null;
  currentUserId?: number | null;
  onUpdateNote?: (
    discussionId: string,
    noteId: number,
    body: string,
  ) => Promise<boolean>;
  onDeleteNote?: (discussionId: string, noteId: number) => Promise<boolean>;
  updatingNoteKey?: string | null;
  deletingNoteKey?: string | null;
  updateNoteError?: string | null;
  deleteNoteErrorKey?: string | null;
  deleteNoteError?: string | null;
  onClearUpdateNoteError?: () => void;
  onClearDeleteNoteError?: () => void;
  onEditing?: (editor: string, active: boolean) => void;
}

export interface DiffThreadVersionHintInfo {
  author?: GitLabNoteDC['author'];
  authorName: string;
  versionNumber: number;
  changedAt: string;
  target?: 'line' | 'file';
  href?: string;
  external?: boolean;
  onOpenVersion?: () => void;
}

interface DiffThreadVMPayload {
  noteEdits?: DiscussionNoteEdits;
  draftReview?: DraftNoteActions;
  replyDraft?: ReplyDraft;
  markdownScope?: GitlabMarkdownScope;
  thread: InlineDiffThread;
  versionHint?: DiffThreadVersionHintInfo;
  onResolveThread?: (discussionId: string, resolved: boolean) => void;
  resolvingDiscussionId?: string | null;
  onReplyThread?: (discussionId: string, body: string) => Promise<boolean>;
  replyingDiscussionId?: string | null;
  replyErrorDiscussionId?: string | null;
  replyError?: string | null;
  onClearReplyError?: () => void;
  expanded?: boolean;
  onToggleExpand?: () => void;
  placement?: 'inline' | 'file' | 'conversation';
  currentUserId?: number | null;
  onUpdateNote?: (
    discussionId: string,
    noteId: number,
    body: string,
  ) => Promise<boolean>;
  onDeleteNote?: (discussionId: string, noteId: number) => Promise<boolean>;
  updatingNoteKey?: string | null;
  deletingNoteKey?: string | null;
  updateNoteError?: string | null;
  deleteNoteErrorKey?: string | null;
  deleteNoteError?: string | null;
  onClearUpdateNoteError?: () => void;
  onClearDeleteNoteError?: () => void;
  onEditing?: (editor: string, active: boolean) => void;
}

interface DiffCommentFormVMPayload {
  imageLabel?: string;
  readOnly?: boolean;
  draftReview?: DraftNoteActions;
  markdownScope?: GitlabMarkdownScope;
  errorMessage: string | null;
  isSubmitting: boolean;
  rangeLabel?: string | null;
  suggestionLines?: readonly string[];
  draft: CommentDraft;
  setBody: (body: string) => void;
  onCancel: () => void;
  onSubmit: (
    body: string,
    saveDraft?: (input: CreateDiffCommentInput) => Promise<boolean>,
  ) => Promise<void>;
}

export class InlineNoteVM extends VM<InlineNoteVMPayload> {
  readonly editor = new DiscussionNoteEditor(
    () => ({
      ...this.payload,
      onUpdateDiscussionNote: this.payload.onUpdateNote,
      onDeleteDiscussionNote: this.payload.onDeleteNote,
    }),
    this.unmountSignal,
    this.payload.noteEdits,
  );
  @actionBound changeEditBody(body: string) {
    this.editor.changeBody(body);
  }
  willMount() {
    const { note } = this.payload;
    reaction(
      () => this.editor.isEditing,
      (active) => {
        this.payload.onEditing?.(`note:${note.id}`, active);
      },
      { signal: this.unmountSignal, fireImmediately: this.editor.isEditing },
    );
  }

  willUnmount() {
    if (this.editor.isEditing)
      this.payload.onEditing?.(`note:${this.payload.note.id}`, false);
  }
}

export class DiffThreadVM extends VM<DiffThreadVMPayload> {
  readonly review = new DraftNoteForm(() => this.payload.draftReview);
  @observable private accessor manuallyExpanded: boolean | null = null;
  private readonly localDraft = new ReplyDraft();
  get draft() {
    return this.payload.replyDraft ?? this.localDraft;
  }

  get isReplying() {
    return this.draft.openInDiff;
  }

  @computed get initialReplyBody() {
    // Restore the draft on opening or expanding, without tracking keystrokes.
    return this.isReplying && this.expanded
      ? untracked(() => this.draft.body)
      : '';
  }

  @computed get hasReplyBody() {
    return this.draft.hasBody;
  }

  @computed get expanded() {
    return (
      this.payload.expanded ??
      this.manuallyExpanded ??
      !this.payload.thread.resolved
    );
  }

  willMount() {
    reaction(
      () => this.expanded && this.isReplying,
      (active) => this.payload.onEditing?.('reply', active),
      { signal: this.unmountSignal, fireImmediately: this.isReplying },
    );

    reaction(
      () =>
        [
          this.payload.thread.discussionId,
          this.payload.thread.resolved,
        ] as const,
      () => {
        this.manuallyExpanded = null;
      },
      {
        signal: this.unmountSignal,
        equals: (prev, next) => prev[0] === next[0] && prev[1] === next[1],
      },
    );
  }

  willUnmount() {
    if (this.isReplying) this.payload.onEditing?.('reply', false);
  }

  @actionBound toggleExpanded() {
    if (this.payload.onToggleExpand) this.payload.onToggleExpand();
    else this.manuallyExpanded = !this.expanded;
  }

  @actionBound startReply() {
    this.draft.openInDiff = true;
    this.payload.onClearReplyError?.();
  }

  @actionBound cancelReply() {
    if (this.draft.sending || this.review.blocked) return;
    this.review.clearError();
    this.draft.discard();
    this.payload.onClearReplyError?.();
  }

  @actionBound changeReply(body: string) {
    this.review.clearError();
    this.draft.body = body;
    if (
      this.payload.replyErrorDiscussionId ===
        this.payload.thread.discussionId &&
      this.payload.replyError
    )
      this.payload.onClearReplyError?.();
  }

  async submitReply(asDraft = false, resolve = false) {
    const { thread, onReplyThread } = this.payload;
    if (
      !this.hasReplyBody ||
      (resolve && !asDraft) ||
      this.draft.sending ||
      !onReplyThread ||
      this.review.blocked ||
      this.payload.replyingDiscussionId === thread.discussionId
    )
      return;
    if (
      asDraft &&
      (this.payload.replyingDiscussionId ||
        this.payload.resolvingDiscussionId === thread.discussionId)
    )
      return;
    this.review.clearError();
    if (asDraft && this.payload.replyErrorDiscussionId === thread.discussionId)
      this.payload.onClearReplyError?.();
    await this.draft.submit((body) =>
      asDraft
        ? this.review.saveReply(thread.discussionId, body, resolve)
        : onReplyThread(thread.discussionId, body),
    );
  }
}

export class DiffCommentFormVM extends VM<DiffCommentFormVMPayload> {
  readonly review = new DraftNoteForm(() => this.payload.draftReview);
  initialBody = '';

  get canInsertSuggestion() {
    return (
      Boolean(this.payload.suggestionLines?.length) &&
      !this.payload.isSubmitting &&
      !this.review.blocked
    );
  }

  @actionBound insertSuggestion() {
    const textarea = this.textareaRef.current;
    const lines = this.payload.suggestionLines;
    if (!textarea || !lines || !this.canInsertSuggestion) return;
    const next = appendSuggestion(textarea.value, lines);
    textarea.value = next.value;
    this.change(next.value);
    textarea.focus();
    textarea.setSelectionRange(next.selectionStart, next.selectionEnd);
  }

  get canSubmit() {
    return (
      !this.payload.readOnly &&
      !this.payload.isSubmitting &&
      !this.review.blocked &&
      this.payload.draft.hasBody
    );
  }

  @actionBound change(body: string) {
    this.review.clearError();
    this.payload.setBody(body);
  }

  @actionBound submit(asDraft = false) {
    if (!this.canSubmit) return;
    this.review.clearError();
    return asDraft
      ? this.payload.onSubmit(this.payload.draft.body, (input) =>
          this.review.save((actions) => actions.addDiff(input)),
        )
      : this.payload.onSubmit(this.payload.draft.body);
  }

  willMount() {
    this.initialBody = untracked(() => this.payload.draft.body);
  }

  readonly textareaRef = createRef<HTMLTextAreaElement>({
    onSet: (element) => {
      if (!this.initialBody) element.focus({ preventScroll: true });
    },
  });
}

export interface ThreadAvatarProps {
  thread: Pick<InlineDiffThread, 'notes' | 'resolved'>;
  onClick: () => void;
  expanded?: boolean;
}

export class ThreadAvatarVM extends VM<ThreadAvatarProps> {
  readonly anchor = createRef<HTMLDivElement>();
  @observableRef accessor position: { top: number; left: number } | null = null;

  @actionBound private updatePosition() {
    const rect = this.anchor.current?.getBoundingClientRect();
    if (rect) this.position = { top: rect.top - 8, left: rect.left };
  }

  @actionBound show() {
    this.updatePosition();
    window.addEventListener('scroll', this.updatePosition, true);
    window.addEventListener('resize', this.updatePosition);
  }

  @actionBound hide() {
    this.position = null;
    window.removeEventListener('scroll', this.updatePosition, true);
    window.removeEventListener('resize', this.updatePosition);
  }

  didUnmount() {
    this.hide();
  }
}
