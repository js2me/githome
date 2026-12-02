import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GitLabNoteDC } from '@/shared/api/gitlab';
import {
  readReviewedFiles,
  readReviewNote,
} from '@/shared/lib/reviewed-files/note';
import { ReviewSaveBatch } from '@/shared/lib/reviewed-files/save-batch';

const note = (body: string): GitLabNoteDC => ({
  id: 7,
  body,
  author: { id: 1 },
  created_at: '',
  updated_at: '',
});

function setup() {
  const batch = new ReviewSaveBatch<GitLabNoteDC>();
  const saveNote = vi.fn(async (body: string, _id?: number) => note(body));
  const context = {
    readNote: () => batch.note,
    saveNote,
    onSaved: () => undefined,
  };
  const enqueue = (path: string, reviewed = true) => {
    batch.enqueue(
      path,
      {
        reviewed,
        head: 'head',
        base: null,
        file: Promise.resolve({
          status: 'fulfilled',
          value: reviewed
            ? { path, commit: 'head', fingerprint: 'a'.repeat(64) }
            : null,
        }),
      },
      context,
    );
  };
  return { batch, enqueue, saveNote, context };
}

describe('review save batch', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('applies clicks immediately and saves the final status once per burst', async () => {
    const { batch, enqueue, saveNote } = setup();
    enqueue('a');
    enqueue('b');
    enqueue('a', false);
    expect(batch.pending.get('a')?.reviewed).toBe(false);
    expect(batch.pending.get('b')?.reviewed).toBe(true);
    expect(saveNote).not.toHaveBeenCalled();

    await vi.runAllTimersAsync();
    expect(saveNote).toHaveBeenCalledTimes(1);
    expect(
      readReviewedFiles(batch.note?.body ?? '')?.map(({ path }) => path),
    ).toEqual(['b']);
    expect(batch.pending.size).toBe(0);
  });

  it('queues changes during a write and updates the newly created note', async () => {
    const { batch, enqueue, saveNote } = setup();
    let finishWrite!: () => void;
    saveNote.mockImplementationOnce(
      (body) =>
        new Promise((resolve) => {
          finishWrite = () => resolve(note(body));
        }),
    );
    enqueue('a');
    await vi.runAllTimersAsync();
    enqueue('b');
    enqueue('a', false);
    expect(saveNote).toHaveBeenCalledTimes(1);
    finishWrite();
    await vi.runAllTimersAsync();

    expect(saveNote).toHaveBeenCalledTimes(2);
    expect(saveNote.mock.calls[1]?.[1]).toBe(7);
    expect(
      readReviewedFiles(batch.note?.body ?? '')?.map(({ path }) => path),
    ).toEqual(['b']);
  });

  it('serializes discussion activity and file marks without losing either', async () => {
    const { batch, enqueue, saveNote, context } = setup();
    let finishWrite!: () => void;
    saveNote.mockImplementationOnce(
      (body) =>
        new Promise((resolve) => {
          finishWrite = () => resolve(note(body));
        }),
    );
    const openedAt = '2026-12-02T15:00:00.000Z';
    batch.enqueueActivity({ openedAt }, context);
    await vi.runAllTimersAsync();
    const seen = [Date.parse(openedAt), 15] as const;
    batch.enqueueActivity({ seen }, context);
    enqueue('a');
    finishWrite();
    await vi.runAllTimersAsync();

    expect(saveNote).toHaveBeenCalledTimes(2);
    expect(saveNote.mock.calls[1]?.[1]).toBe(7);
    const saved = readReviewNote(batch.note?.body ?? '');
    expect(saved?.files.map(({ path }) => path)).toEqual(['a']);
    expect(saved?.activity).toEqual({ openedAt, seen });
  });

  it('rolls back a failed write without discarding newer changes', async () => {
    const { batch, enqueue, saveNote } = setup();
    let rejectWrite!: (error: Error) => void;
    saveNote.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectWrite = reject;
        }),
    );
    enqueue('a');
    await vi.runAllTimersAsync();
    enqueue('b');
    rejectWrite(new Error('offline'));
    await vi.runAllTimersAsync();

    expect(batch.failure?.error.message).toBe('offline');
    expect(batch.pending.size).toBe(0);
    expect(
      readReviewedFiles(batch.note?.body ?? '')?.map(({ path }) => path),
    ).toEqual(['b']);
  });
});
