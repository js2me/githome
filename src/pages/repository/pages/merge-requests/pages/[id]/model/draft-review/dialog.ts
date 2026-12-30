import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  type DraftChange,
  type DraftNote,
  sameNote,
} from '@/shared/api/gitlab/endpoints/merge-requests/notes/drafts';
import { t } from '@/shared/lib/i18n';
import type { MergeRequestDetailVM } from '../merge-request-detail';
import { reviewCommands } from './commands';
import {
  captureDecision,
  decisionAllowed,
  type ReviewDecision,
} from './decision';

type Prompt =
  | Exclude<DraftChange, { type: 'edit' }>
  | { type: 'discard'; leave: () => void };

export class DraftDialogVM extends WorkspaceVM<{}, MergeRequestDetailVM> {
  readonly page = this.parentViewModel.parentViewModel;
  readonly review = this.page.mrInfo.draftReview;
  @observableRef accessor editing: DraftNote | undefined;
  @observableRef accessor prompt: Prompt | undefined;
  @observable accessor text = '';
  @observable accessor summary = '';
  @observableRef accessor decision: ReviewDecision | undefined =
    this.review.initialDecision;

  get withCommands() {
    return (
      reviewCommands({
        type: 'publishAll',
        originals: this.review.notes,
        summary: this.summary,
      }).length > 0
    );
  }

  get canApprove() {
    return decisionAllowed(this.parentViewModel, 'approve');
  }

  get canRequestChanges() {
    return decisionAllowed(this.parentViewModel, 'requestChanges');
  }

  get decisionBlocked() {
    return !!this.decision && (!this.decision.current() || this.withCommands);
  }

  get publishLabel() {
    return t(
      this.decision?.kind === 'approve'
        ? 'draftReview.publishApprove'
        : this.decision
          ? 'draftReview.publishRequest'
          : 'draftReview.publishAll',
      { count: this.review.notes.length },
    );
  }

  @actionBound chooseDecision(kind: string) {
    if (!this.canChange || this.prompt) return;
    this.decision =
      kind === 'approve' || kind === 'requestChanges'
        ? captureDecision(this.parentViewModel, kind)
        : undefined;
  }

  @actionBound reload() {
    if (this.review.saving || this.review.loading || this.prompt) return;
    if (
      this.decision ||
      this.review.failure === 'draftReview.decisionSkipped' ||
      this.review.failure === 'draftReview.decisionFailed'
    ) {
      this.decision = undefined;
      void this.page.mrInfo.refreshMetadata().catch(() => undefined);
    }
    void this.review.reload();
  }

  get destination() {
    return `${this.page.project?.path_with_namespace ?? ''} !${this.page.mergeRequestIid}`;
  }

  get changes() {
    return !!this.editing && this.editing.note !== this.text;
  }

  get dirty() {
    return this.changes || !!this.summary;
  }

  get canChange() {
    return this.review.available && !this.review.loading && !this.review.saving;
  }

  // Preserve the row (and the focused textarea) when a refresh replaces the
  // server objects, including when another client has removed this draft.
  get rows() {
    const { editing } = this;
    const notes = this.review.notes;
    if (!editing) return notes;
    if (!this.serverNote) return [editing, ...notes];
    return notes.map((note) => (note.id === editing.id ? editing : note));
  }

  private get serverNote() {
    return this.review.notes.find((note) => note.id === this.editing?.id);
  }

  get missing() {
    return this.canChange && !!this.editing && !this.serverNote;
  }

  get conflict() {
    const server = this.serverNote;
    return this.editing && server && !sameNote(this.editing, server)
      ? server
      : undefined;
  }

  get canSave() {
    return (
      this.canChange &&
      !!this.serverNote &&
      !this.conflict &&
      this.changes &&
      !!this.text.trim()
    );
  }

  get canPublishAll() {
    return (
      this.canChange &&
      this.review.notes.length > 0 &&
      !this.editing &&
      !this.decisionBlocked
    );
  }

  replyContext(note: DraftNote) {
    if (!note.discussion_id) return;
    const parent = this.page.mrInfo.mergeRequestDiscussions?.find(
      (thread) => thread.id === note.discussion_id,
    )?.notes[0];
    if (!parent) return;
    const author = parent.author?.username;
    return [author && `@${author}`, parent.body].filter(Boolean).join(' · ');
  }

  describe(note: DraftNote) {
    const pos = note.position;
    const filename = pos?.new_path || pos?.old_path;
    const { start, end } = pos?.line_range ?? {};
    const first = start?.new_line ?? start?.old_line;
    const last =
      end?.new_line ?? end?.old_line ?? pos?.new_line ?? pos?.old_line;
    const line = first && last && first !== last ? `${first}–${last}` : last;
    const target = filename
      ? `${filename}${line ? `:${line}` : ''}`
      : note.commit_id?.slice(0, 8);
    return (
      [note.discussion_id && t('draftReview.reply'), target]
        .filter(Boolean)
        .join(' · ') || t('draftReview.general')
    );
  }

  previous(note: DraftNote) {
    const head = note.position?.head_sha;
    const latest = this.page.mrInfo.mergeRequestDetail?.diff_refs?.head_sha;
    return !!head && !!latest && head !== latest;
  }

  @actionBound edit(note: DraftNote) {
    if (!this.canChange || this.editing) return;
    this.review.message = undefined;
    this.editing = note;
    this.text = note.note;
  }
  @actionBound setText(value: string) {
    if (!this.review.saving) this.text = value;
  }
  @actionBound setSummary(value: string) {
    if (this.review.saving) return;
    this.review.message = undefined;
    this.summary = value;
  }
  @actionBound private stopEditing() {
    this.editing = undefined;
    this.text = '';
  }
  @actionBound cancelEdit() {
    if (this.review.saving) return;
    if (this.changes) this.discard(this.stopEditing);
    else this.stopEditing();
  }
  @actionBound keepMine() {
    const server = this.conflict;
    if (this.canChange && server) this.editing = server;
  }
  @actionBound async save() {
    if (!this.canSave || !this.editing) return;
    if (
      await this.review.change({
        type: 'edit',
        original: this.editing,
        body: this.text,
      })
    )
      this.stopEditing();
  }
  @actionBound propose(type: 'publish' | 'delete', original: DraftNote) {
    if (
      this.prompt ||
      !this.canChange ||
      this.editing ||
      !this.review.notes.includes(original)
    )
      return;
    if (type === 'publish' && (this.summary.trim() || this.decision)) return;
    this.prompt = { type, original };
  }
  @actionBound publishAll() {
    if (this.prompt || !this.canPublishAll) return;
    this.prompt = {
      type: 'publishAll',
      originals: this.review.notes,
      summary: this.summary,
    };
  }
  @actionBound discard(leave: () => void) {
    if (!this.prompt && !this.review.saving)
      this.prompt = { type: 'discard', leave };
  }
  @actionBound close() {
    if (this.review.saving || this.prompt) return;
    if (this.dirty) this.discard(this.review.close);
    else this.review.close();
  }
  @actionBound cancel() {
    this.prompt = undefined;
  }
  @actionBound async confirm() {
    const change = this.prompt;
    if (!change || this.review.saving) return;
    this.prompt = undefined;
    if (change.type === 'discard') {
      change.leave();
    } else if (change.type === 'publishAll' && !this.canPublishAll) {
      return;
    } else if (
      await this.review.change(
        change,
        change.type === 'publishAll' ? this.decision : undefined,
      )
    ) {
      if (change.type === 'delete' && !this.review.notes.length)
        runInAction(() => {
          this.decision = undefined;
        });
      if (change.type === 'publishAll')
        runInAction(() => {
          this.summary = '';
          this.decision = undefined;
        });
    }
  }
}
