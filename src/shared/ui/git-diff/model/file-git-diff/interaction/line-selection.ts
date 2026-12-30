import { actionBound, computed, observable } from '@xmob/core';
import type { CreateDiffCommentInput } from '@/shared/api/forge/review-contracts';
import {
  type DiffLineSelection,
  normalizeDiffLineSelection,
} from '@/shared/lib/diff/diff-line-selection';
import { getSuggestionLines } from '../../discussions/suggestion';
import type { FileGitDiff } from '..';
import { DisposableModel } from '../disposable';
import { getLineCommentInput } from './line-comment-input';

export class FileGitDiffLineSelection extends DisposableModel {
  get canComment() {
    return (
      this.file.parent.payload.canComment && !this.file.content?.localPatch
    );
  }

  get lineSelection() {
    return this.file.draft.lineSelection;
  }

  set lineSelection(selection: DiffLineSelection | null) {
    this.file.draft.lineSelection = selection;
  }

  @actionBound setBody(body: string) {
    this.file.draft.lineComment.body = body;
  }
  @observable accessor selectionAnchorKey: string | null = null;
  @observable accessor isDraggingSelection = false;
  @observable private accessor formRevision = 0;

  @computed get formKey() {
    const selection = this.lineSelection;
    return selection
      ? `${selection.startKey}\0${selection.endKey}\0${this.formRevision}`
      : undefined;
  }

  @computed get suggestionLines() {
    const { payload } = this.file.parent;
    if (
      !payload.canSuggest ||
      !this.canComment ||
      !this.lineSelection ||
      this.isDraggingSelection ||
      this.file.meta.change.deleted_file
    )
      return undefined;
    return getSuggestionLines(
      this.file.rows.baseVirtualRows,
      this.lineSelection,
    );
  }

  private resetBody() {
    if (!this.file.draft.lineComment.body) return;
    this.file.draft.lineComment.body = '';
    // An uncontrolled editor must remount even if the selected range is unchanged.
    this.formRevision++;
  }

  @computed get selectedKeys() {
    const selection = this.lineSelection;
    if (!selection) return new Set<string>();
    const keys = this.file.rows.orderedLineKeys;
    const start = keys.indexOf(selection.startKey);
    const end = keys.indexOf(selection.endKey);
    return new Set(
      start >= 0 && end >= start ? keys.slice(start, end + 1) : [],
    );
  }

  private dragMoved = false;

  constructor(private readonly file: FileGitDiff) {
    super();
  }

  @actionBound
  clearSelection() {
    this.lineSelection = null;
    this.resetBody();
    this.selectionAnchorKey = null;
    if (!this.file.parent.unmountSignal.aborted)
      this.file.parent.payload.onClearSubmitError();
  }

  @actionBound
  applyLineSelection(lineKey: string, shiftKey: boolean) {
    if (!this.canComment || this.file.parent.payload.draftReview?.saving) {
      return;
    }

    if (
      !shiftKey &&
      this.lineSelection &&
      this.lineSelection.startKey === lineKey &&
      this.lineSelection.endKey === lineKey
    ) {
      this.clearSelection();
      return;
    }

    const orderedLineKeys = this.file.rows.orderedLineKeys;
    const anchorKey = shiftKey ? (this.selectionAnchorKey ?? lineKey) : lineKey;
    const nextSelection = normalizeDiffLineSelection(
      anchorKey,
      lineKey,
      orderedLineKeys,
    );

    this.resetBody();
    this.lineSelection = nextSelection;
    this.selectionAnchorKey = anchorKey;
    this.file.parent.payload.onClearSubmitError();
  }

  @actionBound
  handleLineClick(lineKey: string, shiftKey: boolean) {
    if (this.dragMoved) {
      this.dragMoved = false;
      return;
    }

    this.applyLineSelection(lineKey, shiftKey);
  }

  @actionBound
  handleLineMouseDown(lineKey: string) {
    if (!this.canComment || this.file.parent.payload.draftReview?.saving) {
      return;
    }

    this.dragMoved = false;
    this.isDraggingSelection = true;
    window.addEventListener('mouseup', this.finishDrag, { once: true });
    this.selectionAnchorKey = lineKey;
    this.resetBody();
    this.lineSelection = { startKey: lineKey, endKey: lineKey };
    this.file.parent.payload.onClearSubmitError();
  }

  @actionBound
  handleLineMouseEnter(lineKey: string) {
    if (!this.isDraggingSelection || !this.selectionAnchorKey) {
      return;
    }

    this.dragMoved = true;
    this.lineSelection = normalizeDiffLineSelection(
      this.selectionAnchorKey,
      lineKey,
      this.file.rows.orderedLineKeys,
    );
  }

  @actionBound
  async submitLineComment(
    body: string,
    saveDraft?: (input: CreateDiffCommentInput) => Promise<boolean>,
  ) {
    if (!this.lineSelection || !body.trim()) return;
    const { payload } = this.file.parent;
    if (
      payload.isSubmittingComment ||
      payload.draftReview?.saving ||
      !this.canComment
    )
      return;

    const { rows, meta } = this.file;
    const input = getLineCommentInput(
      meta.change,
      rows.baseVirtualRows,
      rows.orderedLineKeys,
      this.lineSelection,
      body,
    );
    if (!input) return;

    const formKey = this.formKey;
    if (saveDraft && payload.submitCommentError) payload.onClearSubmitError();
    const success = await (saveDraft
      ? saveDraft(input)
      : this.file.comments.addComment(input));

    if (
      success &&
      this.formKey === formKey &&
      this.file.draft.lineComment.body === body
    ) {
      this.clearSelection();
    }
  }

  @actionBound private finishDrag() {
    this.isDraggingSelection = false;
  }

  protected override onDispose() {
    if (this.isDraggingSelection)
      window.removeEventListener('mouseup', this.finishDrag);
  }
}
