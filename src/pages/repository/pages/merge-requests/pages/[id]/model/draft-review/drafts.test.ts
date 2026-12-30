import { onlineManager } from '@tanstack/query-core';
import { observable, runInAction } from '@xmob/core';
import { afterEach, expect, it, vi } from 'vitest';
import type { DraftTarget } from '@/shared/api/gitlab/endpoints/merge-requests/notes/drafts';
import type { ReviewDecision } from './decision';
import { DraftReview } from './drafts';

const target: DraftTarget = {
  connection: {
    id: 'a',
    provider: 'gitlab',
    gitlabUrl: 'https://gitlab.example',
    gitToken: 'fixture',
  },
  projectId: 10,
  iid: 5,
  authorId: 3,
  mergeRequestId: 16,
};
const note = {
  id: 77,
  author_id: 3,
  merge_request_id: 16,
  note: 'Private text',
};
function setup() {
  const scope = observable.box<DraftTarget | undefined>(target);
  const controller = new AbortController();
  const published = vi.fn();
  const drafts = new DraftReview({
    target: () => scope.get(),
    refs: () => undefined,
    published,
  });
  drafts.connect(controller.signal);
  return { scope, drafts, controller, published };
}
afterEach(() => vi.unstubAllGlobals());

it('restores drafts only after reconnect and keeps the dialog open while offline', async () => {
  const fetch = vi.fn(async () => Response.json([note]));
  vi.stubGlobal('fetch', fetch);
  onlineManager.setOnline(false);
  const { drafts, controller } = setup();
  try {
    drafts.open();
    await drafts.reload();
    expect(drafts.opened).toBe(true);
    expect(drafts.problem).toBe('connection.offline');
    expect(await drafts.allowDirectDecision(approval())).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
    onlineManager.setOnline(true);
    await vi.waitFor(() => expect(drafts.available).toBe(true));
    expect(drafts.notes).toEqual([note]);
    onlineManager.setOnline(false);
    expect(drafts.opened).toBe(true);
    expect(drafts.available).toBe(false);
    expect(await drafts.change({ type: 'delete', original: note })).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
    controller.abort();
    onlineManager.setOnline(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  } finally {
    controller.abort();
    onlineManager.setOnline(true);
  }
});

function approval(): ReviewDecision {
  return {
    kind: 'approve',
    head: 'c'.repeat(40),
    resolvesThreads: false,
    current: () => true,
    verify: vi.fn(async () => true),
    apply: vi.fn(async () => true),
  };
}

it('never approves automatically when a pending draft disappears on refresh', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json([note]))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json([]));
  vi.stubGlobal('fetch', fetch);
  const { drafts, controller } = setup();
  await vi.waitFor(() => expect(drafts.available).toBe(true));
  const decision = approval();
  expect(await drafts.allowDirectDecision(decision)).toBe(false);
  expect(drafts.initialDecision).toBe(decision);
  await vi.waitFor(() => expect(drafts.loading).toBe(false));
  expect(drafts.opened).toBe(true);
  expect(drafts.notes).toEqual([]);
  expect(decision.apply).not.toHaveBeenCalled();
  drafts.close();
  drafts.open();
  expect(drafts.initialDecision).toBeUndefined();
  controller.abort();
});

it.each(['account', 'dialog', 'revision'])(
  'cancels a pending direct decision after a change to the %s',
  async (change) => {
    const reading = Promise.withResolvers<Response>();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json([]))
      .mockReturnValueOnce(reading.promise)
      .mockResolvedValueOnce(Response.json([]));
    vi.stubGlobal('fetch', fetch);
    const { scope, drafts, controller } = setup();
    await vi.waitFor(() => expect(drafts.available).toBe(true));
    const decision = approval();
    const first = drafts.allowDirectDecision(decision);
    expect(await drafts.allowDirectDecision(decision)).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(2);
    if (change === 'account') {
      runInAction(() => scope.set({ ...target, authorId: 4 }));
    } else if (change === 'dialog') {
      drafts.open();
      drafts.close();
    } else {
      decision.current = () => false;
    }
    reading.resolve(Response.json([]));
    expect(await first).toBe(false);
    expect(drafts.opened).toBe(false);
    expect(decision.apply).not.toHaveBeenCalled();
    controller.abort();
  },
);

it('keeps direct decisions usable when the server has no draft API', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  vi.stubGlobal('fetch', fetch);
  const { drafts, controller } = setup();
  await vi.waitFor(() => expect(drafts.loading).toBe(false));
  expect(drafts.supported).toBe(false);
  expect(await drafts.allowDirectDecision(approval())).toBe(true);
  expect(fetch).toHaveBeenCalledOnce();
  controller.abort();
});

it('drops private drafts on account change and ignores a previous user response that arrives late', async () => {
  const reading = Promise.withResolvers<Response>();
  const fetch = vi
    .fn()
    .mockReturnValueOnce(reading.promise)
    .mockResolvedValueOnce(
      Response.json([{ ...note, id: 78, author_id: 4, note: 'Other' }]),
    );
  vi.stubGlobal('fetch', fetch);
  const { scope, drafts, controller } = setup();
  runInAction(() =>
    scope.set({
      ...target,
      connection: { ...target.connection, id: 'b' },
      authorId: 4,
    }),
  );
  await vi.waitFor(() => expect(drafts.available).toBe(true));
  reading.resolve(Response.json([note]));
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
  expect(drafts.notes.map((n) => n.note)).toEqual(['Other']);
  controller.abort();
  expect(drafts.notes).toEqual([]);
});
it('does not reuse a pending write after a credential change on the same account', async () => {
  const writing = Promise.withResolvers<Response>();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json([]))
    .mockReturnValueOnce(writing.promise)
    .mockResolvedValueOnce(Response.json([]));
  vi.stubGlobal('fetch', fetch);
  const { scope, drafts, controller } = setup();
  await vi.waitFor(() => expect(drafts.available).toBe(true));
  const first = drafts.addGeneral('Private text');
  expect(await drafts.addGeneral('duplicate')).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(2);
  runInAction(() =>
    scope.set({
      ...target,
      connection: { ...target.connection, credentialsRevision: 'second' },
    }),
  );
  writing.resolve(Response.json(note));
  expect(await first).toBe(false);
  expect(drafts.saving).toBe(false);
  expect(drafts.justAdded).toBe(false);
  expect(drafts.notes).toEqual([]);
  controller.abort();
});
it('never sends a line draft with missing revision information', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json([note]));
  vi.stubGlobal('fetch', fetch);
  const { drafts, controller } = setup();
  await vi.waitFor(() => expect(drafts.available).toBe(true));
  expect(
    await drafts.addDiff({
      oldLine: null,
      newLine: 1,
      oldPath: 'hello',
      newPath: 'hello',
      body: 'test',
    }),
  ).toBe(false);
  expect(fetch).toHaveBeenCalledOnce();
  controller.abort();
});
it('locks an uncertain publication until the user refreshes the list', async () => {
  const fetch = vi
    .fn()
    .mockImplementation(async (_url: string, options: RequestInit) =>
      options.method === 'PUT'
        ? new Response(null, { status: 500 })
        : Response.json([note]),
    );
  vi.stubGlobal('fetch', fetch);
  const { drafts, controller, published } = setup();
  await vi.waitFor(() => expect(drafts.available).toBe(true));
  drafts.open();
  await vi.waitFor(() => expect(drafts.loading).toBe(false));
  const publish = () =>
    drafts.change({ type: 'publishAll', originals: drafts.notes, summary: '' });
  expect(await publish()).toBe(false);
  expect(drafts.failure).toBe('draftReview.publishFailed');
  expect(await publish()).toBe(false);
  expect(
    fetch.mock.calls.filter(([, options]) => options.method === 'PUT'),
  ).toHaveLength(1);
  expect(published).toHaveBeenCalledOnce();
  await drafts.reload();
  expect(drafts.available).toBe(true);
  drafts.close();
  controller.abort();
});
