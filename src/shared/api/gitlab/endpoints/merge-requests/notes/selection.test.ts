import { afterEach, expect, it, vi } from 'vitest';
import { changeDrafts, type DraftNote, type DraftTarget } from './drafts';

const target: DraftTarget = {
  connection: {
    id: 'test',
    provider: 'gitlab',
    gitlabUrl: 'https://example.test',
    gitToken: 'fixture',
  },
  projectId: 12,
  iid: 4,
  mergeRequestId: 24,
  authorId: 7,
};
const signal = new AbortController().signal;
const note = {
  id: 10,
  author_id: target.authorId,
  merge_request_id: target.mergeRequestId,
  note: 'Please test',
};
const secret = { ...note, id: 12, note: '/assign @private' };
const other = { ...note, id: 15, note: 'Thanks' };
const summary = 'Review complete';
const path = '/projects/12/merge_requests/4';
const root = `${path}/draft_notes`;
const publish = (
  originals: DraftNote[],
  retained: DraftNote[],
  text = summary,
) =>
  changeDrafts(
    target,
    { type: 'publishAll', originals, retained, summary: text },
    signal,
  );

function server(notes: DraftNote[], version = '19.7.0-ee') {
  const state = {
    mr: {
      id: target.mergeRequestId,
      iid: target.iid,
      project_id: target.projectId,
    },
    user: target.authorId,
    writes: [] as unknown[][],
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options: RequestInit) => {
      const endpoint = new URL(url, 'http://localhost').pathname.split(
        '/api/v4',
      )[1];
      if (!options.method || options.method === 'GET') {
        expect(options.cache).toBe('no-store');
        if (endpoint === '/version') return Response.json({ version });
        if (endpoint === '/user') return Response.json({ id: state.user });
        if (endpoint === root) return Response.json(notes);
        if (endpoint === path) return Response.json(state.mr);
        const item = notes.find(({ id }) => endpoint === `${root}/${id}`);
        if (item) return Response.json(item);
        throw new Error(endpoint);
      }
      const body = options.body && JSON.parse(String(options.body));
      state.writes.push([options.method, endpoint, body]);
      if (endpoint === `${path}/notes`)
        return Response.json({ id: 112, body: body.body });
      if (endpoint === `${root}/bulk_publish`) {
        if (version !== '19.7.0-ee' || !Array.isArray(body.ids))
          throw new Error('Unsafe bulk publication');
        notes = notes.filter(({ id }) => !body.ids.includes(id));
      } else {
        notes = notes.filter(({ id }) => endpoint !== `${root}/${id}/publish`);
      }
      return new Response(null, { status: 204 });
    }),
  );
  return state;
}
afterEach(() => vi.unstubAllGlobals());

it('sends an explicit ID list even when publishing only the summary', async () => {
  const state = server([secret, note]);
  await expect(publish([], [note, secret])).resolves.toEqual([note, secret]);
  expect(state.writes).toEqual([
    ['POST', `${root}/bulk_publish`, { ids: [], note: summary }],
  ]);
});

it('checks an empty list against the current account and MR', async () => {
  const state = server([]);
  await expect(publish([], [])).resolves.toEqual([]);
  expect(state.writes).toEqual([
    ['POST', `${root}/bulk_publish`, { ids: [], note: summary }],
  ]);
});
it.each(['user', 'id', 'iid', 'project_id'] as const)(
  'blocks summary publication if %s changed',
  async (field) => {
    const state = server([]);
    if (field === 'user') state.user++;
    else state.mr[field]++;
    await expect(publish([], [])).rejects.toMatchObject({
      key: 'draftReview.changed',
    });
    expect(state.writes).toEqual([]);
  },
);

it.each(['19.5.0-ce', '19.7.0-pre', 'unknown'])(
  'on %s posts a separate summary without touching unselected drafts',
  async (version) => {
    const state = server([note, secret, other], version);
    await expect(publish([note, other], [secret])).resolves.toEqual([secret]);
    expect(state.writes).toEqual([
      ['PUT', `${root}/10/publish`, undefined],
      ['PUT', `${root}/15/publish`, undefined],
      ['POST', `${path}/notes`, { body: summary }],
    ]);
    state.writes.length = 0;
    await expect(publish([], [secret])).resolves.toEqual([secret]);
    expect(state.writes).toEqual([
      ['POST', `${path}/notes`, { body: summary }],
    ]);
  },
);

it.each([
  { originals: [note], retained: [] },
  { originals: [note], retained: [secret, other] },
  { originals: [note], retained: [{ ...secret, note: 'Changed' }] },
  { originals: [note], retained: [{ ...secret, resolve_discussion: true }] },
  { originals: [note], retained: [{ ...secret, author_id: 12 }] },
  { originals: [note], retained: [note] },
  { originals: [note, note], retained: [] },
  { originals: [], retained: [note, secret], text: '  ' },
])(
  'rejects missing, stale, duplicated or empty choices (%#)',
  async ({ originals, retained, text }) => {
    const state = server([note, secret]);
    await expect(publish(originals, retained, text)).rejects.toMatchObject({
      key: 'draftReview.changed',
    });
    expect(state.writes).toEqual([]);
  },
);
