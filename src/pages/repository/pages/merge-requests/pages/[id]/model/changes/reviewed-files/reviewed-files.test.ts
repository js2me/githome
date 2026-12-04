import { describe, expect, it, vi } from 'vitest';
import type {
  GitLabDiscussionDC,
  GitLabMergeRequestChangeDC,
} from '@/shared/api/gitlab';
import {
  getFileReviewFingerprint,
  getReviewedFilePath,
} from '@/shared/lib/reviewed-files/fingerprint';
import {
  formatReviewedFiles,
  readReviewedFiles,
  readReviewNote,
} from '@/shared/lib/reviewed-files/note';
import {
  getDiscussionCursor,
  getDiscussionScrollTarget,
} from './discussion-cursor';
import { findReviewedFilesNote } from './reviewed-files-note';

const file = {
  path: 'src/<file--> " with\nlinebreak.ts',
  commit: 'abc123',
  fingerprint: 'a'.repeat(64),
};
const body = formatReviewedFiles([file]);
const discussion = (
  id: number,
  authorId: number,
  noteBody = body,
  individual_note = true,
): GitLabDiscussionDC => ({
  id: String(id),
  individual_note,
  notes: [
    {
      id,
      body: noteBody,
      author: { id: authorId },
      created_at: '',
      updated_at: '',
    },
  ],
});

describe('review note', () => {
  it('round-trips file paths safely inside one HTML comment', () => {
    expect(body).toMatch(/^👀\n\n<!-- /);
    expect(body.match(/-->/g)).toHaveLength(1);
    expect(readReviewedFiles(body)).toEqual([file]);
    expect(readReviewedFiles(formatReviewedFiles([]))).toEqual([]);
  });

  it('finds a customized review note by its hidden marker, not its message', () => {
    const message = '🚀 Взял в ревью';
    const custom = formatReviewedFiles([file], undefined, message);
    expect(readReviewNote(custom)).toMatchObject({ message, files: [file] });
    expect(readReviewNote(message)).toBeNull();
    expect(
      findReviewedFilesNote([discussion(20, 1, custom, false)], 1)?.id,
    ).toBe(20);
  });

  it('finds the latest valid top-level note of the current reviewer, even after a reply', () => {
    const replied = discussion(8, 1, body, false);
    replied.notes.push(discussion(11, 2, 'ready for review').notes[0]);
    const unrelated = discussion(10, 2, 'A different conversation', false);
    unrelated.notes.push(discussion(12, 1).notes[0]);
    const notes = [
      discussion(6, 2),
      discussion(7, 1, '👀'),
      replied,
      unrelated,
      discussion(9, 1, body.replace(file.fingerprint, 'invalid')),
      discussion(5, 1),
      discussion(4, 1),
    ];
    expect(findReviewedFilesNote(notes, 1)?.id).toBe(8);
    expect(findReviewedFilesNote([...notes, discussion(13, 1)], 1)?.id).toBe(
      13,
    );
    expect(findReviewedFilesNote(notes, 2)?.id).toBe(6);
    expect(findReviewedFilesNote(notes, null)).toBeUndefined();
    expect(readReviewedFiles(body.replace('[{', '[null,{'))).toBeNull();
  });

  it('keeps reading legacy file notes and round-trips compact review activity', () => {
    const openedAt = '2026-12-02T15:00:00.000Z';
    const seen = [Date.parse(openedAt), 42] as const;
    const next = formatReviewedFiles([file], { openedAt, seen });
    expect(readReviewNote(body)?.activity).toEqual({});
    expect(readReviewNote(next)).toEqual({
      files: [file],
      activity: { openedAt, seen },
      message: '👀',
    });
    expect(findReviewedFilesNote([discussion(42, 1, next)], 1)?.body).toBe(
      next,
    );
  });
});

describe('discussion cursor', () => {
  it('jumps to the first unresolved thread in timeline order even if already read', () => {
    const plainNote = discussion(1, 2, 'Comment');
    const resolved = discussion(2, 2, 'Resolved', false);
    resolved.notes[0] = {
      ...resolved.notes[0],
      resolvable: true,
      resolved: true,
    };
    const first = discussion(3, 1, 'First unresolved', false);
    const seenAt = '2026-12-02T15:00:00Z';
    first.notes[0] = {
      ...first.notes[0],
      created_at: seenAt,
      updated_at: seenAt,
      resolvable: true,
      resolved: false,
    };
    const next = discussion(4, 2, 'Next unresolved', false);
    next.notes[0] = {
      ...next.notes[0],
      resolvable: true,
      resolved: false,
      updated_at: '2026-12-03T15:00:00Z',
    };
    expect(
      getDiscussionScrollTarget([plainNote, resolved, first, next], 1, [
        Date.parse(seenAt),
        first.notes[0].id,
      ]),
    ).toEqual({ discussionId: first.id });
  });

  it('tracks replies and edits, not own comments or eyes notes', () => {
    const created_at = '2026-12-01T15:00:00Z';
    const updated_at = '2026-12-02T15:00:00Z';
    const later = '2026-12-03T15:00:00Z';
    const entry = discussion(3, 2, 'Thread', false);
    const first = { ...entry.notes[0], created_at, updated_at: created_at };
    entry.notes = [
      first,
      { ...first, id: 5, updated_at },
      { ...first, id: 6, created_at: updated_at },
      { ...first, id: 7, updated_at: later, body },
      { ...first, id: 8, updated_at: later, author: { id: 1 } },
    ];
    expect(getDiscussionCursor([entry], 1)).toEqual([
      Date.parse(updated_at),
      6,
    ]);
    entry.notes[0] = { ...first, updated_at: later };
    expect(getDiscussionCursor([entry], 1)).toEqual([Date.parse(later), 3]);
  });

  it('jumps to the first unread update, or the latest when there is no unread boundary', () => {
    const date = '2026-12-02T15:00:00Z';
    const time = Date.parse(date);
    const entry = discussion(3, 2, 'Thread', false);
    const first = { ...entry.notes[0], created_at: date, updated_at: date };
    entry.notes = [
      first,
      { ...first, id: 4, author: { id: 1 } },
      { ...first, id: 5 },
      { ...first, id: 6 },
      { ...first, id: 7, body },
    ];
    expect(getDiscussionScrollTarget([entry], 1, [time, 3])).toEqual({
      discussionId: entry.id,
      noteId: 5,
    });
    for (const seen of [undefined, [time, 6] as const]) {
      expect(getDiscussionScrollTarget([entry], 1, seen)).toEqual({
        discussionId: entry.id,
        noteId: 6,
      });
    }
  });
});

const change: GitLabMergeRequestChangeDC = {
  old_path: 'before.ts',
  new_path: 'after.ts',
  diff: '@@ -1 +1 @@\n-before\n+after',
  renamed_file: true,
  deleted_file: false,
  new_file: false,
};

describe('file review fingerprint', () => {
  it('compares the file patch and ignores unrelated change metadata', async () => {
    const loadBlobId = vi.fn();
    const fingerprint = await getFileReviewFingerprint(change, loadBlobId);
    expect(fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(
      await getFileReviewFingerprint(
        { ...change, file_hash: 'other', generated_file: true },
        loadBlobId,
      ),
    ).toBe(fingerprint);
    expect(
      await getFileReviewFingerprint(
        { ...change, diff: `${change.diff}!` },
        loadBlobId,
      ),
    ).not.toBe(fingerprint);
    expect(
      await getFileReviewFingerprint(
        { ...change, b_mode: '100755' },
        loadBlobId,
      ),
    ).not.toBe(fingerprint);
    expect(loadBlobId).not.toHaveBeenCalled();
  });

  it('compares blob ids when GitLab truncates or omits the patch', async () => {
    const loadBlobId = vi.fn(async (side: 'old' | 'new') =>
      side === 'old' ? 'before' : 'after',
    );
    const binary = { ...change, diff: 'Binary files differ' };
    const fingerprint = await getFileReviewFingerprint(binary, loadBlobId);
    expect(loadBlobId.mock.calls).toEqual([
      ['old', 'before.ts'],
      ['new', 'after.ts'],
    ]);
    expect(
      await getFileReviewFingerprint(
        { ...change, too_large: true },
        loadBlobId,
      ),
    ).toBe(fingerprint);
    expect(
      await getFileReviewFingerprint(binary, async () => 'different'),
    ).not.toBe(fingerprint);
  });

  it('only reads the existing side for deleted and created files', async () => {
    const loadBlobId = vi.fn(async () => 'blob');
    const deleted = { ...change, diff: '', deleted_file: true };
    expect(getReviewedFilePath(deleted)).toBe('before.ts');
    await getFileReviewFingerprint(deleted, loadBlobId);
    expect(loadBlobId.mock.calls).toEqual([['old', 'before.ts']]);
    loadBlobId.mockClear();
    await getFileReviewFingerprint(
      { ...change, diff: '', new_file: true },
      loadBlobId,
    );
    expect(loadBlobId.mock.calls).toEqual([['new', 'after.ts']]);
  });
});
