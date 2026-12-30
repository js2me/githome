import { afterEach, expect, it, vi } from 'vitest';
import {
  changeDrafts,
  createDraft,
  type DraftNote,
  type DraftTarget,
  readDrafts,
} from './drafts';

const target: DraftTarget = {
  connection: {
    id: 'local',
    provider: 'gitlab',
    gitlabUrl: 'https://example.test/git',
    gitToken: 'fixture',
  },
  projectId: 81,
  iid: 2,
  mergeRequestId: 490,
  authorId: 18,
};
const signal = new AbortController().signal;
const note: DraftNote = {
  id: 1,
  note: 'Is this case covered?',
  author_id: 18,
  merge_request_id: 490,
  position: { new_path: 'some/path.ts', new_line: 12 },
};
const next = { ...note, id: 2, note: 'update the docs' };
const root = '/projects/81/merge_requests/2/draft_notes';
afterEach(() => vi.unstubAllGlobals());

it('keeps long private draft lists out of the offline cache without assuming REST pagination', async () => {
  const notes = Array.from({ length: 108 }, (_, i) => ({
    ...note,
    id: 108 - i,
  }));
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(notes));
  vi.stubGlobal('fetch', fetch);
  const result = await readDrafts(target, signal);
  expect(result).toHaveLength(108);
  expect(result[0].id).toBe(1);
  expect(fetch).toHaveBeenCalledExactlyOnceWith(
    expect.stringContaining(root),
    expect.objectContaining({ cache: 'no-store' }),
  );
});
it.each([
  { author_id: 3 },
  { merge_request_id: 2 },
  { id: 1.5 },
  { note: null },
  { discussion_id: {} },
])('rejects unexpected private data %o', async (fields) => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValueOnce(Response.json([{ ...note, ...fields }])),
  );
  await expect(readDrafts(target, signal)).rejects.toMatchObject({
    key: 'draftReview.changed',
  });
});
it('preserves a multi-line draft on the old side of a renamed file', async () => {
  const fetch = vi
    .fn()
    .mockImplementationOnce(async (_url: string, options: RequestInit) =>
      Response.json({ ...note, ...JSON.parse(String(options.body)) }),
    );
  vi.stubGlobal('fetch', fetch);
  const refs = { base_sha: 'base', head_sha: 'head', start_sha: 'start' };
  await createDraft(
    target,
    {
      refs,
      input: {
        oldPath: 'old.ts',
        newPath: 'new.ts',
        oldLine: 6,
        newLine: null,
        body: '  keep the guard  ',
        lineRange: {
          start: { oldLine: 4, newLine: null, type: 'old' },
          end: { oldLine: 6, newLine: null, type: 'old' },
        },
      },
    },
    signal,
  );
  const [url, options] = fetch.mock.calls[0];
  expect(url.endsWith(root)).toBe(true);
  expect(options.method).toBe('POST');
  const { position, note: text } = JSON.parse(options.body);
  expect(text).toBe('  keep the guard  ');
  expect(position).toMatchObject({
    ...refs,
    position_type: 'text',
    old_path: 'old.ts',
    new_path: 'new.ts',
    old_line: 6,
    line_range: {
      start: { type: 'old', old_line: 4 },
      end: { type: 'old', old_line: 6 },
    },
  });
  expect(position.line_range.start.line_code).toMatch(/_4_$/);
  expect(position).not.toHaveProperty('new_line');
});
it('does not confirm a reply saved outside the requested thread', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ ...note, discussion_id: 'different' }),
      ),
  );
  await expect(
    createDraft(target, { body: note.note, replyTo: 'original' }, signal),
  ).rejects.toMatchObject({ key: 'draftReview.changed' });
});
it('asks GitLab to resolve a thread only when publishing an explicit reply draft', async () => {
  const returned = {
    ...note,
    discussion_id: 'thread',
    resolve_discussion: true,
  };
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(returned));
  vi.stubGlobal('fetch', fetch);
  await expect(
    createDraft(
      target,
      { body: note.note, replyTo: 'thread', resolve: true },
      signal,
    ),
  ).resolves.toEqual(returned);
  expect(fetch).toHaveBeenCalledOnce();
  const [url, options] = fetch.mock.calls[0];
  expect(url.endsWith(root)).toBe(true);
  expect(options.method).toBe('POST');
  expect(JSON.parse(options.body)).toEqual({
    note: note.note,
    in_reply_to_discussion_id: 'thread',
    resolve_discussion: true,
  });
});
it('never resolves from a general draft or accepts an ignored or added resolution flag', async () => {
  const reply = { ...note, discussion_id: 'thread' };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(reply))
    .mockResolvedValueOnce(
      Response.json({ ...reply, resolve_discussion: true }),
    );
  vi.stubGlobal('fetch', fetch);
  await expect(
    createDraft(target, { body: note.note, resolve: true }, signal),
  ).rejects.toMatchObject({ key: 'draftReview.changed' });
  expect(fetch).not.toHaveBeenCalled();
  await expect(
    createDraft(
      target,
      { body: note.note, replyTo: 'thread', resolve: true },
      signal,
    ),
  ).rejects.toMatchObject({ key: 'draftReview.changed' });
  await expect(
    createDraft(target, { body: note.note, replyTo: 'thread' }, signal),
  ).rejects.toMatchObject({ key: 'draftReview.changed' });
  expect(fetch).toHaveBeenCalledTimes(2);
});
it('keeps the editor open if a server strips Markdown indentation', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValueOnce(Response.json({ ...note, note: '/close' })),
  );
  await expect(
    createDraft(target, { body: '    /close' }, signal),
  ).rejects.toMatchObject({ key: 'draftReview.changed' });
});
it('does not confirm a line draft saved without the diff position', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValueOnce(Response.json({ ...note, position: null })),
  );
  await expect(
    createDraft(
      target,
      {
        refs: { base_sha: 'base', head_sha: 'head', start_sha: 'start' },
        input: {
          body: note.note,
          oldPath: 'a',
          newPath: 'b',
          oldLine: null,
          newLine: 1,
        },
      },
      signal,
    ),
  ).rejects.toMatchObject({ key: 'draftReview.changed' });
});
it.each([
  { rows: [note, next] },
  { rows: [] },
  { rows: [{ ...note, note: 'replaced' }] },
  { rows: [{ ...note, position: { ...note.position, new_line: 14 } }] },
  { rows: [{ ...note, discussion_id: 'another' }] },
  { rows: [{ ...note, resolve_discussion: true }] },
])('never bulk publishes an unreviewed draft list %o', async ({ rows }) => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(rows));
  vi.stubGlobal('fetch', fetch);
  await expect(
    changeDrafts(
      target,
      { type: 'publishAll', originals: [note], summary: '' },
      signal,
    ),
  ).rejects.toMatchObject({ key: 'draftReview.changed' });
  expect(fetch).toHaveBeenCalledOnce();
});
it('uses the reviewed IDs and sends a summary on servers supporting draft selection', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ version: '19.7.0-ee' }))
    .mockResolvedValueOnce(Response.json([next, note]))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json([]));
  vi.stubGlobal('fetch', fetch);
  await expect(
    changeDrafts(
      target,
      { type: 'publishAll', originals: [note, next], summary: 'Thanks!' },
      signal,
    ),
  ).resolves.toEqual([]);
  const [url, options] = fetch.mock.calls[2];
  expect(url.endsWith(`${root}/bulk_publish`)).toBe(true);
  expect(options.method).toBe('POST');
  expect(JSON.parse(options.body)).toEqual({ ids: [1, 2], note: 'Thanks!' });
});

const publishAll = (summary = '') =>
  changeDrafts(
    target,
    { type: 'publishAll', originals: [note, next], summary },
    signal,
  );
const noContent = () => new Response(null, { status: 204 });

it.each(['19.1.0-ce', '19.6.3-ee', '19.7.0-pre', 'unknown', null])(
  'on %s publishes individually and preserves the summary as Markdown',
  async (version) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        version
          ? Response.json({ version })
          : new Response(null, { status: 403 }),
      )
      .mockResolvedValueOnce(Response.json([note, next]))
      .mockResolvedValueOnce(noContent())
      .mockResolvedValueOnce(Response.json(next))
      .mockResolvedValueOnce(noContent())
      .mockResolvedValueOnce(Response.json({ id: 41 }))
      .mockResolvedValueOnce(Response.json([]));
    vi.stubGlobal('fetch', fetch);
    const summary = '    /approve\n    /close  \n';
    await expect(publishAll(summary)).resolves.toEqual([]);
    expect(
      fetch.mock.calls.map(([url, options]) => [
        options.method ?? 'GET',
        url.split('/api/v4')[1],
      ]),
    ).toEqual([
      ['GET', '/version'],
      ['GET', root],
      ['PUT', `${root}/1/publish`],
      ['GET', `${root}/2`],
      ['PUT', `${root}/2/publish`],
      ['POST', '/projects/81/merge_requests/2/notes'],
      ['GET', root],
    ]);
    expect(JSON.parse(fetch.mock.calls[5][1].body)).toEqual({ body: summary });
  },
);
it('stops an older server from publishing a changed second draft or the summary', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ version: '19.6.0' }))
    .mockResolvedValueOnce(Response.json([note, next]))
    .mockResolvedValueOnce(noContent())
    .mockResolvedValueOnce(
      Response.json({ ...next, note: 'Rewritten elsewhere' }),
    );
  vi.stubGlobal('fetch', fetch);
  await expect(publishAll('Summary')).rejects.toMatchObject({
    key: 'draftReview.publishFailed',
  });
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(fetch.mock.calls[3][0]).toMatch(/draft_notes\/2$/);
});
it('identifies a failed recheck after a successfully submitted review', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ version: '19.7.1' }))
    .mockResolvedValueOnce(Response.json([note, next]))
    .mockResolvedValueOnce(noContent())
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', fetch);
  await expect(publishAll('Summary')).rejects.toMatchObject({
    key: 'draftReview.readAfterPublishFailed',
  });
  expect(fetch).toHaveBeenCalledTimes(4);
});

const position = {
  position_type: 'text',
  start_sha: 'start',
  base_sha: 'base',
  head_sha: 'head',
  new_path: 'src/code.ts',
  old_path: 'code.ts',
  new_line: 16,
  line_range: {
    start: { type: 'new', new_line: 14 },
    end: { type: 'new', new_line: 16 },
  },
};
const body = '    /approve  \n';
const edit = (original: DraftNote) =>
  changeDrafts(target, { type: 'edit', original, body }, signal);
it('re-sends the full diff position on edit and accepts reordered and null fields', async () => {
  const original = { ...note, position };
  const updated = {
    ...original,
    note: body,
    discussion_id: null,
    position: {
      old_line: null,
      ...Object.fromEntries(Object.entries(position).reverse()),
    },
  };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json([
        { ...original, position: { old_line: null, ...original.position } },
      ]),
    )
    .mockResolvedValueOnce(Response.json(updated));
  vi.stubGlobal('fetch', fetch);
  await expect(edit(original)).resolves.toEqual([updated]);
  const options = fetch.mock.calls[1][1];
  expect(options.method).toBe('PUT');
  expect(JSON.parse(options.body)).toEqual({ note: body, position });
});
it.each([null, {}, { position_type: 'text', new_path: null, head_sha: null }])(
  'leaves out empty position %o when editing a regular note',
  async (position) => {
    const original = { ...note, position };
    const updated = { ...original, note: body, position: null };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json([original]))
      .mockResolvedValueOnce(Response.json(updated));
    vi.stubGlobal('fetch', fetch);
    await expect(edit(original)).resolves.toEqual([updated]);
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ note: body });
  },
);
it('does not accept a lost diff position on edit', async () => {
  const original = { ...note, position };
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(Response.json([original]))
      .mockResolvedValueOnce(
        Response.json({ ...original, note: body, position: null }),
      ),
  );
  await expect(edit(original)).rejects.toMatchObject({
    key: 'draftReview.changed',
  });
});
it.each(['edit', 'delete', 'publish'] as const)(
  'does not %s a previously changed draft',
  async (type) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json([{ ...note, note: 'new text' }]));
    vi.stubGlobal('fetch', fetch);
    await expect(
      changeDrafts(target, { type, original: note, body: 'edited' }, signal),
    ).rejects.toMatchObject({ key: 'draftReview.changed' });
    expect(fetch).toHaveBeenCalledOnce();
  },
);
it('stops if navigation interrupts the recheck', async () => {
  const controller = new AbortController();
  const fetch = vi.fn().mockImplementationOnce(async () => {
    controller.abort();
    return Response.json([note]);
  });
  vi.stubGlobal('fetch', fetch);
  await expect(
    changeDrafts(
      target,
      { type: 'publish', original: note },
      controller.signal,
    ),
  ).rejects.toMatchObject({ name: 'AbortError' });
  expect(fetch).toHaveBeenCalledOnce();
});
