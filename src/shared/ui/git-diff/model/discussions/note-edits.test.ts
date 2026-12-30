import { expect, it, onTestFinished, vi } from 'vitest';
import { DiscussionNoteEdits } from '@/shared/lib/gitlab/discussions/discussion-note-editor';
import type { Globals } from '@/shared/model/globals';
import { InlineNoteVM } from '../discussion-rows';

function setup() {
  const noteEdits = new DiscussionNoteEdits();
  const onUpdateNote =
    vi.fn<(discussion: string, id: number, text: string) => Promise<boolean>>();
  const mount = (body = 'Original', discussionId = 'review', id = 21) => {
    const onEditing = vi.fn();
    const model = new InlineNoteVM({} as Globals, {
      id: `note-${id}`,
      payload: {
        note: { id, body, created_at: '2026-12-30', updated_at: '2026-12-30' },
        discussionId,
        noteEdits,
        onUpdateNote,
        onEditing,
      },
    });
    model.mount();
    onTestFinished(() => {
      if (!model.unmountSignal.aborted) model.unmount();
    });
    return model;
  };
  const first = mount();
  first.editor.start();
  first.changeEditBody('Pending change');
  return { mount, first, onUpdateNote };
}

it('keeps unsaved text across virtualization without leaking to other notes', () => {
  const { mount, first } = setup();
  first.unmount();
  expect(mount('Other', 'elsewhere').editor.isEditing).toBe(false);
  expect(mount('Other', 'review', 22).editor.isEditing).toBe(false);
  const next = mount();
  expect(next.editor.initialEditBody).toBe('Pending change');
  expect(next.payload.onEditing).toHaveBeenCalledWith('note:21', true);
  next.editor.cancel();
  expect(mount().editor.isEditing).toBe(false);
});

it('closes the replacement editor when a cache update remounts it during a successful save', async () => {
  const { mount, first, onUpdateNote } = setup();
  const saved = Promise.withResolvers<boolean>();
  onUpdateNote.mockReturnValueOnce(saved.promise);
  const pending = first.editor.save();
  first.unmount();
  const next = mount('Pending change');
  expect(next.editor.isEditing).toBe(true);
  await next.editor.save();
  expect(onUpdateNote).toHaveBeenCalledExactlyOnceWith(
    'review',
    21,
    'Pending change',
  );
  saved.resolve(true);
  await pending;
  expect(next.editor.isEditing).toBe(false);
  expect(next.payload.onEditing).toHaveBeenLastCalledWith('note:21', false);
  expect(mount('Pending change').editor.isEditing).toBe(false);
});

it('preserves later text even if the first edit is accepted after remounting', async () => {
  const { mount, first, onUpdateNote } = setup();
  const saved = Promise.withResolvers<boolean>();
  onUpdateNote.mockReturnValueOnce(saved.promise);
  const pending = first.editor.save();
  first.unmount();
  const next = mount('Pending change');
  next.changeEditBody('Later change');
  saved.resolve(true);
  await pending;
  expect(next.editor.isEditing).toBe(true);
  next.unmount();
  expect(mount().editor.initialEditBody).toBe('Later change');
});

it('retains rejected edits and clears them only after a successful retry', async () => {
  const { mount, first, onUpdateNote } = setup();
  onUpdateNote.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await first.editor.save();
  first.unmount();
  const next = mount();
  expect(next.editor.initialEditBody).toBe('Pending change');
  await next.editor.save();
  expect(next.editor.isEditing).toBe(false);
  expect(mount().editor.isEditing).toBe(false);
});

it('does not clear a newly reopened edit with the same text', async () => {
  const { first, onUpdateNote } = setup();
  const saved = Promise.withResolvers<boolean>();
  onUpdateNote.mockReturnValueOnce(saved.promise);
  const pending = first.editor.save();
  first.editor.cancel();
  first.editor.start();
  first.changeEditBody('Pending change');
  saved.resolve(true);
  await pending;
  expect(first.editor.isEditing).toBe(true);
});
