import { afterEach, expect, it, vi } from 'vitest';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { applySuggestions } from './apply';
import { request, thread } from './fixture';
import { collectSuggestions } from './list';

const root = '/projects/17/merge_requests/7';
const detail = `${root}?render_html=true&include_rebase_in_progress=true`;
const source = '/projects/71/repository/branches/feature%2Ffork';
const discussion = `${root}/discussions/thread-5`;
const branch = {
  name: 'feature/fork',
  commit: { id: request.sha },
  can_push: true,
};
const applied = (id = 5, line = 10) => ({
  ...thread(id, line).notes[0].suggestions[0],
  applied: true,
  appliable: false,
});

function setup(threads = [thread()]) {
  const controller = new AbortController();
  const connection: GitLabConnection = {
    id: 'local',
    provider: 'gitlab',
    gitlabUrl: 'https://example.test',
    gitToken: 'fixture',
  };
  const mr = structuredClone(request);
  const items = collectSuggestions(threads);
  const submit = (message = '') =>
    applySuggestions(connection, 17, mr, items, message, controller.signal);
  const reads: Record<string, unknown> = {
    [detail]: structuredClone(request),
    [source]: structuredClone(branch),
  };
  for (const item of threads) reads[`${root}/discussions/${item.id}`] = item;
  const write = vi.fn(() => Response.json(applied()));
  const calls: string[] = [];
  const fetch = vi.fn(async (url: string, options: RequestInit) => {
    const path = url.split('/api/v4')[1];
    calls.push(`${options.method ?? 'GET'} ${path}`);
    if (options.method === 'PUT') return write();
    const result = reads[path];
    return result instanceof Response ? result : Response.json(result);
  });
  vi.stubGlobal('fetch', fetch);
  return {
    calls,
    connection,
    controller,
    fetch,
    items,
    mr,
    reads,
    submit,
    write,
  };
}

afterEach(() => vi.unstubAllGlobals());

it('re-reads the target discussion, MR and source fork branch before a single PUT', async () => {
  const { calls, fetch, submit } = setup();
  const message = '  Fix the guard\n\nAs discussed.  ';
  await submit(message);
  expect(calls).toEqual([
    `GET ${discussion}`,
    `GET ${detail}`,
    `GET ${source}`,
    'PUT /suggestions/5/apply',
  ]);
  for (const [, options] of fetch.mock.calls) {
    expect(options.cache).toBe('no-store');
    expect(options.headers).toMatchObject({ 'PRIVATE-TOKEN': 'fixture' });
  }
  const options = fetch.mock.calls[3][1];
  expect(options.redirect).toBe('error');
  expect(JSON.parse(String(options.body))).toEqual({ commit_message: message });
});

it('rechecks each discussion once and accepts a reordered response to a batch', async () => {
  const first = thread();
  first.notes.push(thread(6, 12).notes[0]);
  const { calls, fetch, submit, write } = setup([first, thread(7, 14)]);
  write.mockReturnValueOnce(
    Response.json([applied(7, 14), applied(6, 12), applied()]),
  );
  await submit('  \n');
  expect(calls).toEqual([
    `GET ${discussion}`,
    `GET ${root}/discussions/thread-7`,
    `GET ${detail}`,
    `GET ${source}`,
    'PUT /suggestions/batch_apply',
  ]);
  expect(JSON.parse(String(fetch.mock.calls[4][1].body))).toEqual({
    ids: [5, 6, 7],
  });
});

it('blocks overlapping ranges before making any request', async () => {
  const { fetch, submit } = setup([thread(), thread(6, 11)]);
  await expect(submit()).rejects.toMatchObject({
    key: 'suggestions.overlap',
    uncertain: false,
  });
  expect(fetch).not.toHaveBeenCalled();
});

it.each([
  { id: 25 },
  { iid: 8 },
  { state: 'closed' },
  { project_id: 21 },
  { target_project_id: 31 },
  { source_project_id: 72 },
  { source_branch: 'other' },
  { target_branch: 'dev' },
  { sha: 'd'.repeat(40) },
  { rebase_in_progress: true },
  { diff_refs: { ...request.diff_refs, start_sha: 'f'.repeat(40) } },
])('rejects a changed MR %o', async (patch) => {
  const { reads, submit, write } = setup();
  reads[detail] = { ...request, ...patch };
  await expect(submit()).rejects.toMatchObject({
    key: 'suggestions.changed',
    uncertain: false,
  });
  expect(write).not.toHaveBeenCalled();
});

it.each([
  [{ can_push: false }, 'suggestions.forbidden'],
  [{ can_push: undefined }, 'suggestions.forbidden'],
  [{ name: 'other' }, 'suggestions.changed'],
  [{ commit: { id: 'd'.repeat(40) } }, 'suggestions.changed'],
] as const)('rejects a changed source branch %o', async (patch, key) => {
  const { reads, submit, write } = setup();
  reads[source] = { ...branch, ...patch };
  await expect(submit()).rejects.toMatchObject({ key, uncertain: false });
  expect(write).not.toHaveBeenCalled();
});

const original = thread().notes[0];
const change = original.suggestions[0];
it.each([
  { id: 300 },
  { noteable_id: 500 },
  { project_id: 71 },
  { noteable_iid: 22 },
  { noteable_type: 'Issue' },
  { body: 'Edited' },
  { updated_at: 'later' },
  { resolved: true },
  { author: { ...original.author, id: 88 } },
  { position: { ...original.position, new_path: 'other.ts' } },
  { position: { ...original.position, new_line: 10 } },
  { position: { ...original.position, line_range: null } },
  { suggestions: [] },
  { suggestions: [{ ...change, to_content: 'edited' }] },
  { suggestions: [{ ...change, from_content: 'edited' }] },
  { suggestions: [{ ...change, from_line: 9 }] },
  { suggestions: [{ ...change, applied: true }] },
  { suggestions: [{ ...change, appliable: false }] },
])('does not apply a changed note %o', async (patch) => {
  const { reads, submit, write } = setup();
  reads[discussion] = { ...thread(), notes: [{ ...original, ...patch }] };
  await expect(submit()).rejects.toMatchObject({
    key: 'suggestions.changed',
    uncertain: false,
  });
  expect(write).not.toHaveBeenCalled();
});

it.each(['account', 'revision', 'selection', 'position', 'aborted'])(
  'discards a confirmation invalidated locally during the reads (%s)',
  async (reason) => {
    const { connection, controller, items, mr, submit, write } = setup();
    const result = submit();
    if (reason === 'account') connection.gitToken = 'changed';
    if (reason === 'revision') mr.diff_refs.head_sha = 'e'.repeat(40);
    if (reason === 'selection') items[0].to_content = 'changed';
    if (reason === 'position') items[0].position.line_range = null;
    if (reason === 'aborted') controller.abort();
    await expect(result).rejects.toMatchObject({ uncertain: false });
    expect(write).not.toHaveBeenCalled();
  },
);

it.each([
  [403, 'suggestions.forbidden'],
  [404, 'suggestions.changed'],
  [503, 'suggestions.checkFailed'],
] as const)(
  'never writes after a %i preflight failure',
  async (status, key) => {
    const { reads, submit, write } = setup();
    reads[discussion] = new Response(null, { status });
    await expect(submit()).rejects.toMatchObject({ key, uncertain: false });
    expect(write).not.toHaveBeenCalled();
  },
);

it.each([
  [400, 'suggestions.applyFailed'],
  [401, 'suggestions.forbidden'],
  [403, 'suggestions.forbidden'],
  [404, 'suggestions.changed'],
  [409, 'suggestions.changed'],
  [422, 'suggestions.applyFailed'],
  [429, 'suggestions.applyFailed'],
] as const)(
  'reports a rejected write (%i) without a retry',
  async (status, key) => {
    const { submit, write } = setup();
    write.mockReturnValueOnce(new Response(null, { status }));
    await expect(submit()).rejects.toMatchObject({ key, uncertain: false });
    expect(write).toHaveBeenCalledOnce();
  },
);

it.each([
  () => {
    throw new TypeError('connection interrupted');
  },
  () => {
    throw new DOMException('aborted', 'AbortError');
  },
  () => new Response(null, { status: 503 }),
  () => new Response(null, { status: 204 }),
  () => Response.json(applied(), { status: 202 }),
  () => new Response('{'),
  () => Response.json({ ...applied(), to_content: 'unexpected' }),
  () => Response.json({ ...applied(), applied: false }),
])('treats an unconfirmed commit as uncertain (case %#)', async (response) => {
  const { submit, write } = setup();
  write.mockImplementationOnce(response);
  await expect(submit()).rejects.toMatchObject({
    key: 'suggestions.uncertain',
    uncertain: true,
  });
  expect(write).toHaveBeenCalledOnce();
});

it.each([
  { result: [applied()] },
  { result: [applied(), applied()] },
  { result: [applied(), applied(7, 12)] },
  { result: [applied(), { ...applied(6, 12), from_line: 14 }] },
])('flags an incomplete or unexpected batch (case %#)', async ({ result }) => {
  const { submit, write } = setup([thread(), thread(6, 12)]);
  write.mockReturnValueOnce(Response.json(result));
  await expect(submit('Two suggestions')).rejects.toMatchObject({
    uncertain: true,
  });
  expect(write).toHaveBeenCalledOnce();
});

it.each([
  { id: 'other' },
  { individual_note: true },
  { notes: [] },
  { notes: [original, { ...original, suggestions: [] }] },
])(
  'requires the same unambiguous discussion and note (case %#)',
  async (patch) => {
    const { reads, submit, write } = setup();
    reads[discussion] = { ...thread(), ...patch };
    await expect(submit()).rejects.toMatchObject({
      key: 'suggestions.changed',
      uncertain: false,
    });
    expect(write).not.toHaveBeenCalled();
  },
);
