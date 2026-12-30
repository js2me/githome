import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReviewDiscussion } from '@/shared/api/forge/review-contracts';
import {
  type CommitDiscussionChange,
  writeCommitDiscussion,
} from './discussions';

const parent = '1'.repeat(40);
const sha = '2'.repeat(40);
const target = {
  sha,
  projectId: 77,
  connection: {
    id: 'user',
    gitlabUrl: 'https://gitlab.example',
    gitToken: 'test',
  },
};
const after = `/projects/77/repository/commits/${sha}`;
const url = `${after}/discussions`;
const note = {
  id: 15,
  body: '  你好 ',
  author: { id: 7 },
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};
const discussion: ReviewDiscussion = {
  id: 'f'.repeat(40),
  individual_note: false,
  notes: [note],
};
const input = {
  body: note.body,
  oldPath: 'file.ts',
  newPath: 'new.ts',
  oldLine: null,
  newLine: null,
};
const position = {
  old_path: input.oldPath,
  new_path: input.newPath,
  start_sha: parent,
  base_sha: parent,
  head_sha: sha,
};

function server() {
  const state = {
    latest: note,
    status: 201,
    wrong: false,
    requests: [] as { method: string; path: string; body?: unknown }[],
  };
  const fetch = vi.fn<typeof globalThis.fetch>(async (input, opts) => {
    const path = String(input).split('/api/v4').at(-1)!;
    const method = opts?.method ?? 'GET';
    const body = opts?.body ? JSON.parse(String(opts.body)) : undefined;
    state.requests.push({ method, path, body });
    if (method === 'GET') {
      expect(opts?.cache).toBe('no-store');
      return Response.json(state.latest);
    }
    if (method === 'DELETE') return new Response(null, { status: 204 });
    if (method === 'PUT') return Response.json({ ...note, body: body.body });
    if (path.endsWith('/comments')) return Response.json(body, { status: 201 });
    if (path.endsWith('/notes'))
      return Response.json(
        { ...note, id: 22, body: body.body },
        { status: 201 },
      );
    return Response.json(
      {
        ...discussion,
        notes: [{ ...note, position: state.wrong ? undefined : body.position }],
      },
      { status: state.status },
    );
  });
  vi.stubGlobal('fetch', fetch);
  return state;
}
const write = (change: CommitDiscussionChange) =>
  writeCommitDiscussion(target, change, new AbortController().signal);
afterEach(() => vi.unstubAllGlobals());

describe('GitLab commit discussions', () => {
  it('distinguishes single comments from threads while preserving the exact Markdown', async () => {
    const state = server();
    await write({ kind: 'comment', body: note.body });
    await write({ kind: 'thread', body: note.body });
    expect(state.requests).toEqual([
      { method: 'POST', path: `${after}/comments`, body: { note: note.body } },
      { method: 'POST', path: url, body: { body: note.body } },
    ]);
  });
  it('anchors file, added and removed lines and image comments to the commit and its parent', async () => {
    const state = server();
    const image = { x: 2, y: 4, width: 12, height: 32 };
    for (const partial of [{}, { oldLine: 4 }, { newLine: 8 }, { image }])
      await write({ kind: 'inline', parent, input: { ...input, ...partial } });
    expect(state.requests.map(({ body }) => body)).toEqual([
      { body: note.body, position: { ...position, position_type: 'file' } },
      {
        body: note.body,
        position: { ...position, position_type: 'text', old_line: 4 },
      },
      {
        body: note.body,
        position: { ...position, position_type: 'text', new_line: 8 },
      },
      {
        body: note.body,
        position: { ...position, position_type: 'image', ...image },
      },
    ]);
  });
  it('does not send invalid targets, empty bodies, aborted writes or replies to individual comments', async () => {
    const state = server();
    const change: CommitDiscussionChange = { kind: 'thread', body: 'notes' };
    await expect(
      writeCommitDiscussion(
        { ...target, sha: 'main' },
        change,
        new AbortController().signal,
      ),
    ).rejects.toThrow();
    await expect(
      writeCommitDiscussion(target, change, AbortSignal.abort()),
    ).rejects.toThrow();
    await expect(
      write({ kind: 'inline', input, parent: 'main' }),
    ).rejects.toThrow();
    await expect(
      write({ kind: 'inline', input, parent: sha }),
    ).rejects.toThrow();
    await expect(write({ kind: 'thread', body: '  ' })).rejects.toThrow();
    for (const bad of [
      { id: '../users' },
      { individual_note: true },
      { notes: [{ ...note, system: true }] },
    ])
      await expect(
        write({
          kind: 'reply',
          discussion: { ...discussion, ...bad },
          body: 'test',
        }),
      ).rejects.toThrow();
    expect(state.requests).toEqual([]);
  });
  it('does not overwrite or delete a comment edited by another device', async () => {
    const state = server();
    state.latest = { ...note, body: 'updated elsewhere' };
    await expect(
      write({ kind: 'edit', discussion, noteId: 15, body: 'edit' }),
    ).rejects.toMatchObject({ key: 'commits.noteChanged' });
    await expect(
      write({ kind: 'delete', discussion, noteId: 15 }),
    ).rejects.toMatchObject({ key: 'commits.noteChanged' });
    expect(state.requests.map((r) => r.method)).toEqual(['GET', 'GET']);
  });
  it('keeps the rest of the thread after a reply, edit and deletion', async () => {
    const state = server();
    const reply = await write({ kind: 'reply', discussion, body: 'thanks' });
    expect(reply?.notes.at(-1)).toMatchObject({ id: 22, body: 'thanks' });
    const edit = await write({
      kind: 'edit',
      discussion: reply!,
      noteId: 15,
      body: 'reworded',
    });
    expect(edit?.notes[0].body).toBe('reworded');
    state.latest = edit!.notes[0] as typeof note;
    const deleted = await write({
      kind: 'delete',
      discussion: edit!,
      noteId: 15,
    });
    expect(deleted?.notes).toEqual(reply?.notes.slice(1));
    const notes = `${url}/${discussion.id}/notes`;
    expect(state.requests).toEqual([
      { method: 'POST', path: notes, body: { body: 'thanks' } },
      { method: 'GET', path: `${notes}/15` },
      { method: 'PUT', path: `${notes}/15`, body: { body: 'reworded' } },
      { method: 'GET', path: `${notes}/15` },
      { method: 'DELETE', path: `${notes}/15` },
    ]);
  });
  it('does not retry forbidden, ambiguous or wrongly positioned writes', async () => {
    const state = server();
    const change: CommitDiscussionChange = { kind: 'inline', parent, input };
    state.status = 403;
    await expect(write(change)).rejects.toMatchObject({
      key: 'commits.noteDenied',
    });
    state.status = 503;
    await expect(write(change)).rejects.toMatchObject({
      key: 'commits.noteUncertain',
    });
    state.status = 201;
    state.wrong = true;
    await expect(write(change)).rejects.toMatchObject({
      key: 'commits.noteUncertain',
    });
    expect(state.requests).toHaveLength(3);
  });
});
