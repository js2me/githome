import {
  actionBound,
  computed,
  observable,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  type DraftChange,
  type DraftNote,
  sameNote,
} from '@/shared/api/gitlab/endpoints/merge-requests/notes/drafts';
import { internalNote } from '@/shared/lib/gitlab/discussions/internal';
import { t } from '@/shared/lib/i18n';
import type { MergeRequestDetailVM } from '../merge-request-detail';
import { reviewCommands } from './commands';
import {
  captureDecision,
  decisionAllowed,
  prepareCompletion,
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
  // Until the reviewer makes a selection the dialog follows the current
  // list. Explicit choices are pinned to the exact text and position.
  @observableRef private accessor selection:
    | ReadonlyMap<number, DraftNote>
    | undefined;
  @observableRef accessor decision: ReviewDecision | undefined =
    this.review.initialDecision;
  @observableRef private accessor completion: ReviewDecision | undefined;
  private check?: AbortController;

  protected override willMount() {
    reaction(
      () => decisionAllowed(this.parentViewModel, 'reviewed'),
      () => this.checkCompletion(),
      { signal: this.unmountSignal, fireImmediately: true },
    );
  }

  @actionBound private checkCompletion() {
    this.check?.abort();
    this.completion = undefined;
    if (!decisionAllowed(this.parentViewModel, 'reviewed')) return;
    this.check = new AbortController();
    const signal = AbortSignal.any([this.check.signal, this.unmountSignal]);
    void prepareCompletion(this.parentViewModel, signal)
      .then((option) => {
        if (!signal.aborted)
          runInAction(() => {
            this.completion = option;
          });
      })
      .catch(() => undefined);
  }

  get canComplete() {
    return this.completion?.current() === true;
  }

  get completionOnly() {
    return (
      this.decision?.kind === 'reviewed' &&
      !this.selected.length &&
      !this.summary.trim()
    );
  }

  get needsSummary() {
    return !this.selected.length && this.decision?.kind !== 'reviewed';
  }

  isSelected(note: DraftNote) {
    if (!this.selection) return true;
    const item = this.selection.get(note.id);
    return !!item && (item === note || sameNote(item, note));
  }

  @computed get selected() {
    return this.review.notes.filter((note) => this.isSelected(note));
  }

  get allSelected() {
    return this.selected.length === this.review.notes.length;
  }

  @actionBound toggleAll(include: boolean) {
    if (!this.canChange || this.editing || this.prompt) return;
    this.selection = new Map(
      include ? this.review.notes.map((note) => [note.id, note]) : [],
    );
  }

  @actionBound toggle(note: DraftNote, include: boolean) {
    if (
      !this.canChange ||
      this.editing ||
      this.prompt ||
      !this.review.notes.includes(note)
    )
      return;
    const next = new Map(this.selected.map((item) => [item.id, item]));
    if (include) next.set(note.id, note);
    else next.delete(note.id);
    this.selection = next;
  }

  @computed get withCommands() {
    return (
      reviewCommands({
        type: 'publishAll',
        originals: this.selected,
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
    if (this.decision?.kind === 'reviewed')
      return t(
        this.completionOnly
          ? 'draftReview.markReviewed'
          : this.selected.length
            ? 'draftReview.publishReviewed'
            : 'draftReview.summaryReviewed',
        { count: this.selected.length },
      );
    if (!this.selected.length)
      return t(
        this.decision?.kind === 'approve'
          ? 'draftReview.summaryApprove'
          : this.decision
            ? 'draftReview.summaryRequest'
            : 'draftReview.postSummary',
      );
    return t(
      this.decision?.kind === 'approve'
        ? 'draftReview.publishApprove'
        : this.decision
          ? 'draftReview.publishRequest'
          : this.allSelected
            ? 'draftReview.publishAll'
            : 'draftReview.publishSelected',
      { count: this.selected.length },
    );
  }

  @actionBound chooseDecision(kind: string) {
    if (!this.canChange || this.prompt) return;
    if (kind === 'reviewed') {
      if (this.canComplete && !this.withCommands)
        this.decision = this.completion;
      return;
    }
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
      this.review.failure === 'draftReview.decisionFailed' ||
      this.review.failure === 'draftReview.completionFailed'
    ) {
      this.decision = undefined;
      void this.page.mrInfo.refreshMetadata().catch(() => undefined);
    }
    this.checkCompletion();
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
    const pinned = this.review.initialNoteId;
    const current = this.review.notes;
    const first = pinned && current.find((note) => note.id === pinned);
    const notes = first
      ? [first, ...current.filter((note) => note !== first)]
      : current;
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
      (!this.needsSummary || !!this.summary.trim()) &&
      !this.editing &&
      !this.decisionBlocked
    );
  }

  get showForm() {
    return (
      !this.editing &&
      (!!this.summary ||
        !!this.review.notes.length ||
        (this.canChange && !this.review.problem && !this.review.message))
    );
  }

  get showSingle() {
    return (
      this.review.notes.length > 1 &&
      this.allSelected &&
      !this.summary.trim() &&
      !this.decision
    );
  }

  private parentNote(note: DraftNote) {
    if (!note.discussion_id) return;
    return this.page.mrInfo.mergeRequestDiscussions?.find(
      (thread) => thread.id === note.discussion_id,
    )?.notes[0];
  }
  internalReply(note: DraftNote) {
    return internalNote(this.parentNote(note));
  }
  replyContext(note: DraftNote) {
    const parent = this.parentNote(note);
    if (!parent) return;
    const author = parent.author?.username;
    return [author && `@${author}`, parent.body].filter(Boolean).join(' · ');
  }

  describe(note: DraftNote) {
    const pos = note.position;
    const filename = pos?.new_path || pos?.old_path;
    if (
      filename &&
      pos?.position_type === 'image' &&
      pos.x != null &&
      pos.y != null
    )
      return `${filename} · X ${pos.x}, Y ${pos.y}`;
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
    if (this.review.saving || this.prompt) return;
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
    const id = this.editing.id;
    const selected = this.isSelected(this.editing);
    if (
      await this.review.change({
        type: 'edit',
        original: this.editing,
        body: this.text,
      })
    ) {
      runInAction(() => {
        this.stopEditing();
        const updated = this.review.notes.find((item) => item.id === id);
        if (this.selection && updated) this.toggle(updated, selected);
      });
    }
  }
  @actionBound propose(type: 'publish' | 'delete', original: DraftNote) {
    if (
      this.prompt ||
      !this.canChange ||
      this.editing ||
      !this.review.notes.includes(original)
    )
      return;
    if (
      type === 'publish' &&
      (!this.isSelected(original) || this.summary.trim() || this.decision)
    )
      return;
    this.prompt = { type, original };
  }
  @actionBound publishAll() {
    if (this.prompt || !this.canPublishAll) return;
    this.prompt = {
      type: 'publishAll',
      originals: this.selected,
      retained: this.review.notes.filter((note) => !this.isSelected(note)),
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
          if (this.decision?.kind === 'reviewed') this.completion = undefined;
          // A partial response may include new drafts from another client.
          // Retry only unmodified comments from the submitted selection.
          this.selection = new Map(
            change.originals.map((item) => [item.id, item]),
          );
          this.summary = '';
          this.decision = undefined;
        });
    }
  }
}
