import { expect, it, onTestFinished, vi } from 'vitest';
import { FileReviewDraft } from '@/shared/lib/diff/review-session/drafts';
import type { Globals } from '@/shared/model/globals';
import type { DraftNoteActions } from '@/shared/ui/add-to-review/model/draft';
import { DiffCommentFormVM, DiffThreadVM } from '../discussion-rows';
import type { FileGitDiff } from '../file-git-diff';
import { FileGitDiffComments } from '../file-git-diff/interaction/comments';
import { FileGitDiffLineSelection } from '../file-git-diff/interaction/line-selection';

const paths = { oldPath: 'before.ts', newPath: 'after.ts' };
const code = '    /approve\n    /close  \n';

function fixture() {
  const draftReview = {
    available: true,
    saving: false,
    error: 'Draft rejected',
    clearError: vi.fn(),
    addGeneral: vi.fn<DraftNoteActions['addGeneral']>(),
    addDiff: vi.fn<DraftNoteActions['addDiff']>().mockResolvedValue(true),
    addReply: vi.fn<DraftNoteActions['addReply']>().mockResolvedValue(true),
  };
  const setReviewed = vi.fn();
  const onAddComment = vi
    .fn<DraftNoteActions['addDiff']>()
    .mockResolvedValue(true);
  const onReplyThread = vi
    .fn<DraftNoteActions['addReply']>()
    .mockResolvedValue(true);
  const payload = {
    fileReview: { head: 'head', base: 'base', store: { setReviewed } },
    autoReviewEnabled: true,
    canComment: true,
    canSuggest: false,
    onAddComment,
    onReplyThread,
    draftReview,
    onClearSubmitError: vi.fn(),
  };
  const draft = new FileReviewDraft();
  const change = { old_path: paths.oldPath, new_path: paths.newPath };
  const file = {
    change,
    draft,
    meta: { change },
    parent: { unmountSignal: new AbortController().signal, payload },
    rows: {
      orderedLineKeys: ['a', 'b'],
      baseVirtualRows: [
        {
          type: 'line',
          lineKey: 'a',
          line: { type: 'delete', oldLine: 12, newLine: null },
        },
        {
          type: 'line',
          lineKey: 'b',
          line: {
            type: 'add',
            oldLine: null,
            newLine: 14,
            text: '  return 0;',
          },
        },
      ],
    },
  } as unknown as FileGitDiff;
  const comments = new FileGitDiffComments(file);
  const selection = new FileGitDiffLineSelection(file);
  Object.assign(file, { comments, selection });
  const line = new DiffCommentFormVM({} as Globals, {
    id: 'line',
    payload: {
      draftReview,
      draft: draft.lineComment,
      errorMessage: null,
      isSubmitting: false,
      onSubmit: selection.submitLineComment,
      setBody: selection.setBody,
      onCancel: selection.clearSelection,
    },
  });
  const thread = new DiffThreadVM({} as Globals, {
    id: 'reply',
    payload: {
      draftReview,
      thread: {
        discussionId: 'thread',
        notes: [],
        resolvable: true,
        resolved: false,
      },
      onReplyThread: comments.replyToThread,
    },
  });
  line.mount();
  thread.mount();
  onTestFinished(() => {
    selection.dispose();
    line.unmount();
    thread.unmount();
  });
  return {
    draft,
    comments,
    selection,
    line,
    thread,
    draftReview,
    onAddComment,
    onReplyThread,
    setReviewed,
    payload,
  };
}

it('retains a file draft on error and never changes viewed status when saving it', async () => {
  const { comments, draft, draftReview, onAddComment, setReviewed } = fixture();
  comments.toggleFileCommentOpen();
  comments.setFileCommentBody(code);
  draftReview.addDiff.mockResolvedValueOnce(false);
  await comments.submitFileComment(draft.fileComment.body, true);
  expect(draft.fileOpen).toBe(true);
  expect(draft.fileComment.body).toBe(code);
  expect(comments.review.error).toBe('Draft rejected');
  await comments.submitFileComment(draft.fileComment.body, true);
  expect(draftReview.addDiff).toHaveBeenLastCalledWith({
    ...paths,
    body: code,
    oldLine: null,
    newLine: null,
  });
  expect(draft.fileOpen).toBe(false);
  expect(draft.fileComment.body).toBe('');
  expect(setReviewed).not.toHaveBeenCalled();
  expect(onAddComment).not.toHaveBeenCalled();
});

it('requires a provider opt-in and editable lines to offer a suggestion', () => {
  const { selection, payload } = fixture();
  selection.applyLineSelection('b', false);
  expect(selection.suggestionLines).toBeUndefined();
  payload.canSuggest = true;
  expect(selection.suggestionLines).toEqual(['  return 0;']);
  payload.canComment = false;
  expect(selection.suggestionLines).toBeUndefined();
  payload.canComment = true;
  selection.applyLineSelection('a', false);
  expect(selection.suggestionLines).toBeUndefined();
});

it('appends a suggestion to the local draft and preserves the edited replacement on failure', async () => {
  const { selection, payload, draft, line, draftReview, onAddComment } =
    fixture();
  payload.canSuggest = true;
  selection.applyLineSelection('b', false);
  line.setPayload({
    ...line.payload,
    suggestionLines: selection.suggestionLines,
  });
  const input = {
    value: 'Existing text',
    focus: vi.fn(),
    setSelectionRange: vi.fn(),
  };
  line.textareaRef(input as unknown as HTMLTextAreaElement);
  line.change(input.value);
  line.review.setUploading(true);
  line.insertSuggestion();
  expect(input.value).toBe('Existing text');
  line.review.setUploading(false);
  input.focus.mockClear();
  line.insertSuggestion();
  const prefix = 'Existing text\n\n```suggestion:-0+0\n';
  expect(input.focus).toHaveBeenCalledOnce();
  expect(input.setSelectionRange).toHaveBeenCalledExactlyOnceWith(
    prefix.length,
    prefix.length + '  return 0;'.length,
  );
  expect(input.value).toBe(
    'Existing text\n\n```suggestion:-0+0\n  return 0;\n```',
  );
  expect(draft.lineComment.body).toBe(input.value);
  const body = input.value.replace('return 0', 'return 1');
  line.change(body);
  draftReview.addDiff.mockResolvedValueOnce(false);
  await line.submit(true);
  expect(draft.lineComment.body).toBe(body);
  await line.submit(true);
  expect(draftReview.addDiff).toHaveBeenLastCalledWith({
    ...paths,
    oldLine: null,
    newLine: 14,
    body,
  });
  expect(draft.lineComment.body).toBe('');
  expect(onAddComment).not.toHaveBeenCalled();
});

it('uses the same old and new positions for an individual line or a reversed selection', async () => {
  const { selection, draft, line, draftReview, onAddComment, setReviewed } =
    fixture();
  selection.applyLineSelection('a', false);
  line.change(code);
  await line.submit(true);
  expect(draftReview.addDiff).toHaveBeenLastCalledWith({
    ...paths,
    body: code,
    oldLine: 12,
    newLine: null,
  });
  expect(selection.lineSelection).toBeNull();
  selection.applyLineSelection('b', false);
  selection.applyLineSelection('a', true);
  line.change('Range note');
  draftReview.addDiff.mockResolvedValueOnce(false);
  await line.submit(true);
  expect(line.review.error).toBe('Draft rejected');
  expect(draft.lineComment.body).toBe('Range note');
  expect(selection.lineSelection).toEqual({ startKey: 'a', endKey: 'b' });
  line.change(code);
  expect(line.review.error).toBe('');
  await line.submit(true);
  expect(draftReview.addDiff).toHaveBeenLastCalledWith({
    ...paths,
    body: code,
    oldLine: null,
    newLine: 14,
    lineRange: {
      start: { type: 'old', oldLine: 12, newLine: null },
      end: { type: 'new', oldLine: null, newLine: 14 },
    },
  });
  expect(draft.lineComment.body).toBe('');
  expect(selection.lineSelection).toBeNull();
  expect(setReviewed).not.toHaveBeenCalled();
  expect(onAddComment).not.toHaveBeenCalled();
});

it('ignores double submission and does not clear later changes or a different line selection', async () => {
  const { selection, draft, line, draftReview, onAddComment } = fixture();
  selection.applyLineSelection('a', false);
  line.change('Shared text');
  const saved = Promise.withResolvers<boolean>();
  draftReview.addDiff.mockReturnValueOnce(saved.promise);
  const pending = line.submit(true);
  expect(line.review.pending).toBe(true);
  await line.submit(true);
  await line.submit();
  expect(draftReview.addDiff).toHaveBeenCalledOnce();
  expect(onAddComment).not.toHaveBeenCalled();
  selection.applyLineSelection('b', false);
  line.change('Shared text');
  saved.resolve(true);
  await pending;
  expect(draft.lineComment.body).toBe('Shared text');
  expect(selection.lineSelection).toEqual({ startKey: 'b', endKey: 'b' });
});

it('keeps an inline reply on failure and clears only the matching successful reply', async () => {
  const { thread, draftReview, onReplyThread, setReviewed } = fixture();
  thread.startReply();
  thread.changeReply(code);
  draftReview.addReply.mockRejectedValueOnce(new Error('Offline'));
  await thread.submitReply(true);
  expect(thread.hasReplyBody).toBe(true);
  expect(thread.review.error).toBe('Draft rejected');
  await thread.submitReply(true);
  expect(draftReview.addReply).toHaveBeenLastCalledWith('thread', code);
  expect(thread.isReplying).toBe(false);
  expect(thread.hasReplyBody).toBe(false);
  expect(onReplyThread).not.toHaveBeenCalled();
  expect(setReviewed).not.toHaveBeenCalled();
});

it('queues resolution only for an explicitly selected reply with permission', async () => {
  const { thread, draftReview, onReplyThread } = fixture();
  thread.startReply();
  thread.changeReply('Addressed');
  await thread.submitReply(false, true);
  await thread.submitReply(true, true);
  expect(thread.hasReplyBody).toBe(true);
  expect(onReplyThread).not.toHaveBeenCalled();
  expect(draftReview.addReply).not.toHaveBeenCalled();
  thread.setPayload({
    ...thread.payload,
    draftReview: { ...draftReview, canResolveReply: (id) => id === 'thread' },
  });
  await thread.submitReply(true, true);
  expect(draftReview.addReply).toHaveBeenCalledExactlyOnceWith(
    'thread',
    'Addressed',
    true,
  );
  expect(thread.hasReplyBody).toBe(false);
});

it('does not turn an unavailable draft into a published review', async () => {
  const { selection, line, draftReview, payload, draft, onAddComment } =
    fixture();
  selection.applyLineSelection('b', false);
  line.change('Current note');
  payload.canComment = false;
  await line.submit(true);
  payload.canComment = true;
  line.setPayload({ ...line.payload, draftReview: undefined });
  expect(line.review.visible).toBe(false);
  await line.submit(true);
  expect(draftReview.addDiff).not.toHaveBeenCalled();
  expect(onAddComment).not.toHaveBeenCalled();
  expect(draft.lineComment.body).toBe('Current note');
  await line.submit();
  expect(onAddComment).toHaveBeenCalledExactlyOnceWith({
    ...paths,
    body: 'Current note',
    oldLine: null,
    newLine: 14,
  });
  expect(selection.lineSelection).toBeNull();
});
