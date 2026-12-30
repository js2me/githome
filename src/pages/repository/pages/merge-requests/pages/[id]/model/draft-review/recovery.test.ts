import { observable, runInAction } from '@xmob/core';
import { expect, it, onTestFinished, vi } from 'vitest';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import type {
  DraftNote,
  DraftTarget,
} from '@/shared/api/gitlab/endpoints/merge-requests/notes/drafts';
import type { MergeRequestDetailVM } from '../merge-request-detail';
import { DraftDialogVM } from './dialog';
import { DraftReview, draftAuthorId } from './drafts';

const target: DraftTarget = {
  connection: {
    id: 'test',
    provider: 'gitlab',
    gitlabUrl: 'https://gitlab.example',
    gitToken: 'test-token',
  },
  projectId: 12,
  iid: 4,
  mergeRequestId: 24,
  authorId: 7,
};
const note: DraftNote = {
  id: 10,
  author_id: 7,
  merge_request_id: 24,
  note: 'First',
};

async function fixture() {
  const profile = observable({
    data: target.authorId,
    error: null as GitLabApiError | null,
  });
  const server = {
    rows: [note, { ...note, id: 11, note: 'Second' }],
    afterPublish: [] as DraftNote[],
    resolved: false,
    publishStatus: 204,
    failReadAfterPublish: false,
  };
  const writes = vi.fn();
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('/version'))
      return Response.json({ version: '19.7.0-ee' });
    if (!init.method || init.method === 'GET') {
      if (url.includes('/discussions?'))
        return Response.json([
          {
            id: 'thread',
            notes: [{ resolvable: true, resolved: server.resolved }],
          },
        ]);
      if (server.failReadAfterPublish && writes.mock.calls.length) {
        return new Response(null, { status: 500 });
      }
      return Response.json(server.rows);
    }
    writes(init.method, url, init.body && JSON.parse(String(init.body)));
    if (url.endsWith('/publish') || url.endsWith('/bulk_publish')) {
      if (server.publishStatus === 204) server.rows = server.afterPublish;
      return new Response(null, { status: server.publishStatus });
    }
    return Response.json({
      ...server.rows[0],
      ...JSON.parse(String(init.body)),
    });
  });
  vi.stubGlobal('fetch', fetch);
  const published = vi.fn();
  const refreshProfile = vi.fn(async () => {
    runInAction(() => {
      profile.error = null;
    });
  });
  const review = new DraftReview({
    target: () => {
      const authorId = draftAuthorId(profile);
      return authorId ? { ...target, authorId } : undefined;
    },
    profileFailed: () => !!profile.error,
    refreshProfile,
    refs: () => undefined,
    canResolveReply: (id) => id === 'thread' && !server.resolved,
    published,
  });
  const controller = new AbortController();
  review.connect(controller.signal);
  const model = new DraftDialogVM({} as Workspace, {
    id: 'review',
    payload: {},
    parentViewModel: {
      parentViewModel: { mrInfo: { draftReview: review } },
    } as MergeRequestDetailVM,
  });
  model.mount();
  onTestFinished(() => {
    model.unmount();
    controller.abort();
    vi.unstubAllGlobals();
  });
  await vi.waitFor(() => expect(review.available).toBe(true));
  review.open();
  await vi.waitFor(() => expect(review.loading).toBe(false));
  return { server, review, model, writes, published, profile, refreshProfile };
}

it.each([429, 500])(
  'keeps a private edit and summary on a %s profile error, blocking writes until recovery',
  async (status) => {
    const { review, model, writes, profile, refreshProfile } = await fixture();
    model.setSummary('Summary');
    model.edit(review.notes[0]);
    model.setText('Local');
    runInAction(() => {
      profile.error = new GitLabApiError(status);
    });
    expect(review.opened).toBe(true);
    expect(review.problem).toBe('draftReview.profileFailed');
    expect(model.canSave).toBe(false);
    await model.save();
    expect(
      await review.change({
        type: 'publishAll',
        originals: review.notes,
        summary: 'Summary',
      }),
    ).toBe(false);
    expect(writes).not.toHaveBeenCalled();
    await review.reload();
    expect(refreshProfile).toHaveBeenCalledOnce();
    expect(model.rows[0]).toBe(model.editing);
    expect(model.text).toBe('Local');
    expect(model.summary).toBe('Summary');
    expect(model.canSave).toBe(true);
    expect(review.problem).toBeUndefined();
  },
);

it.each([401, 403])(
  'clears private drafts if account verification fails with %s',
  async (status) => {
    const { review, profile } = await fixture();
    runInAction(() => {
      profile.error = new GitLabApiError(status);
    });
    expect(review.opened).toBe(false);
    expect(review.notes).toEqual([]);
    expect(review.available).toBe(false);
  },
);

it('allows comparison and explicit retention without overwriting a later edit', async () => {
  const { server, review, model, writes } = await fixture();
  model.setSummary('Summary');
  model.edit(review.notes[0]);
  model.setText('Local');
  server.rows[0] = { ...note, note: 'Other tab' };
  await model.save();
  expect(review.problem).toBe('draftReview.changed');
  await review.reload();
  expect(model.rows[0]).toBe(model.editing);
  expect(model.conflict?.note).toBe('Other tab');
  expect(model.text).toBe('Local');
  expect(model.canSave).toBe(false);
  await model.save();
  model.keepMine();
  expect(model.canSave).toBe(true);
  expect(writes).not.toHaveBeenCalled();
  server.rows[0] = { ...note, note: 'Even newer' };
  await model.save();
  expect(writes).not.toHaveBeenCalled();
  await review.reload();
  expect(model.conflict?.note).toBe('Even newer');
  model.keepMine();
  await model.save();
  expect(writes).toHaveBeenCalledExactlyOnceWith(
    'PUT',
    expect.stringMatching(/draft_notes\/10$/),
    { note: 'Local' },
  );
  expect(model.editing).toBeUndefined();
  expect(review.notes[0].note).toBe('Local');
  expect(model.summary).toBe('Summary');
});

it('detects changed discussion placement and keeps the server version after confirmed discard', async () => {
  const { server, review, model, writes } = await fixture();
  model.edit(review.notes[0]);
  model.setText('Local');
  server.rows[0] = { ...note, discussion_id: 'moved' };
  await review.reload();
  expect(model.conflict?.discussion_id).toBe('moved');
  model.cancelEdit();
  expect(model.prompt?.type).toBe('discard');
  model.cancel();
  expect(model.text).toBe('Local');
  model.cancelEdit();
  await model.confirm();
  expect(model.editing).toBeUndefined();
  expect(model.rows[0].discussion_id).toBe('moved');
  expect(writes).not.toHaveBeenCalled();
});

it('keeps local text accessible when a draft is published or deleted elsewhere', async () => {
  const { server, review, model, writes } = await fixture();
  model.edit(review.notes[0]);
  model.setText('Local');
  server.rows = [];
  await review.reload();
  expect(model.rows).toEqual([note]);
  expect(model.text).toBe('Local');
  expect(model.missing).toBe(true);
  expect(model.canSave).toBe(false);
  expect(model.canPublishAll).toBe(false);
  await model.save();
  expect(writes).not.toHaveBeenCalled();
});

it('clears a published summary and flags only submitted drafts still present after a partial 204', async () => {
  const { server, review, model, writes, published } = await fixture();
  server.afterPublish = [note, { ...note, id: 12, note: 'New' }];
  model.setSummary('Summary');
  model.publishAll();
  await model.confirm();
  expect(model.summary).toBe('');
  expect(writes).toHaveBeenCalledExactlyOnceWith(
    'POST',
    expect.stringMatching(/bulk_publish$/),
    { ids: [10, 11], note: 'Summary' },
  );
  expect(review.unpublished).toEqual(new Set([10]));
  expect(review.notes).toEqual(server.afterPublish);
  expect(review.message).toBeUndefined();
  expect(published).toHaveBeenCalledOnce();
});

it('checks single publication for remaining drafts and ignores other unpublished drafts', async () => {
  const { server, review, model, published } = await fixture();
  server.afterPublish = server.rows;
  model.propose('publish', review.notes[0]);
  await model.confirm();
  expect(review.unpublished).toEqual(new Set([10]));
  server.afterPublish = server.rows.slice(1);
  model.propose('publish', review.notes[0]);
  await model.confirm();
  expect(review.unpublished.size).toBe(0);
  expect(review.message).toBe('draftReview.published');
  expect(published).toHaveBeenCalledTimes(2);
});

it.each(['publishAll', 'publish'] as const)(
  'blocks resubmission after successful %s with a failed read',
  async (type) => {
    const { server, review, model, writes, published } = await fixture();
    server.afterPublish = [note];
    server.failReadAfterPublish = true;
    if (type === 'publishAll') {
      model.setSummary('Already sent');
      model.publishAll();
    } else {
      model.propose('publish', review.notes[1]);
    }
    await model.confirm();
    expect(review.problem).toBe('draftReview.readAfterPublishFailed');
    expect(model.summary).toBe('');
    expect(model.canPublishAll).toBe(false);
    expect(published).toHaveBeenCalledOnce();
    model.publishAll();
    await model.confirm();
    expect(writes).toHaveBeenCalledOnce();
    server.failReadAfterPublish = false;
    await review.reload();
    expect(review.problem).toBeUndefined();
    expect(model.canPublishAll).toBe(true);
    expect(review.notes).toEqual([note]);
    expect(model.summary).toBe('');
  },
);

it('keeps an unconfirmed summary when the publication request itself fails', async () => {
  const { server, review, model, published } = await fixture();
  server.publishStatus = 500;
  model.setSummary('Preserve me');
  model.publishAll();
  await model.confirm();
  expect(review.problem).toBe('draftReview.publishFailed');
  expect(model.summary).toBe('Preserve me');
  expect(model.canPublishAll).toBe(false);
  expect(published).toHaveBeenCalledOnce();
  await review.reload();
  expect(model.summary).toBe('Preserve me');
});

function choose(
  model: DraftDialogVM,
  kind: 'approve' | 'requestChanges' = 'approve',
) {
  const decision = {
    kind,
    head: 'c'.repeat(40),
    resolvesThreads: false,
    current: vi.fn(() => true),
    verify: vi.fn(async () => true),
    apply: vi.fn(async () => true),
  };
  runInAction(() => {
    model.decision = decision;
  });
  model.setSummary('Check passed');
  return decision;
}

it.each([true, false])(
  'checks that GitLab actually resolved the thread before a decision (resolved=%s)',
  async (resolved) => {
    const { model, server, review, writes } = await fixture();
    server.rows[0] = {
      ...note,
      discussion_id: 'thread',
      resolve_discussion: true,
    };
    await review.reload();
    const decision = choose(model);
    server.resolved = resolved;
    model.publishAll();
    await model.confirm();
    expect(model.summary).toBe('');
    expect(writes).toHaveBeenCalledOnce();
    expect(decision.apply).toHaveBeenCalledTimes(resolved ? 1 : 0);
    expect(review.decisionWithheld).toBe(!resolved);
    expect(review.failure).toBe(
      resolved ? undefined : 'draftReview.resolutionFailed',
    );
  },
);

it('opens a matching reply first and never creates a second draft for the same thread', async () => {
  const { model, server, review, writes } = await fixture();
  server.rows[1] = { ...note, id: 11, discussion_id: 'thread' };
  await review.reload();
  review.close();
  expect(await review.addReply('thread', 'Second', true)).toBe(false);
  expect(await review.addReply('unknown', 'Changed', true)).toBe(false);
  expect(writes).not.toHaveBeenCalled();
  review.viewReply('thread')?.();
  await vi.waitFor(() => expect(review.loading).toBe(false));
  expect(review.opened).toBe(true);
  expect(model.rows[0].id).toBe(11);
});

it('publishes the selected drafts, suppresses excluded commands and keeps the others unchecked', async () => {
  const { model, review, writes, server } = await fixture();
  server.rows[0] = { ...note, note: '/approve' };
  await review.reload();
  const decision = choose(model);
  expect(model.withCommands).toBe(true);
  model.toggle(review.notes[0], false);
  expect(model.withCommands).toBe(false);
  expect(model.canPublishAll).toBe(true);
  server.afterPublish = [server.rows[0]];
  model.publishAll();
  model.toggleAll(true);
  model.setSummary('Do not change a pending review');
  await model.confirm();
  expect(writes).toHaveBeenCalledExactlyOnceWith(
    'POST',
    expect.stringMatching(/bulk_publish$/),
    { ids: [11], note: 'Check passed' },
  );
  expect(decision.apply).toHaveBeenCalledOnce();
  expect(review.message).toBe('draftReview.approved');
  expect(model.selected).toEqual([]);
  expect(review.unpublished.size).toBe(0);
  expect(model.canPublishAll).toBe(false);
  model.propose('publish', review.notes[0]);
  expect(model.prompt).toBeUndefined();
});

it.each([true, false])(
  'preserves inclusion (%s) after a local edit but does not include external edits or new drafts',
  async (included) => {
    const { model, server, review } = await fixture();
    model.toggleAll(false);
    model.toggle(review.notes[0], included);
    model.edit(review.notes[0]);
    model.setText('Updated locally');
    await model.save();
    expect(model.selected.map((item) => item.note)).toEqual(
      included ? ['Updated locally'] : [],
    );
    server.rows[0] = { ...note, note: 'Updated remotely' };
    server.rows.push({ ...note, id: 15, note: 'New' });
    await review.reload();
    expect(model.selected).toEqual([]);
    model.toggleAll(true);
    expect(model.selected).toHaveLength(3);
    server.rows[1] = { ...server.rows[1], discussion_id: 'changed' };
    await review.reload();
    expect(model.selected.map((item) => item.id)).toEqual([10, 15]);
  },
);

it.each([
  { rows: [] },
  { rows: [{ ...note, note: 'Changed' }] },
  { rows: [note, { ...note, id: 14 }] },
])(
  'withholds the decision if retained drafts changed after submission (%#)',
  async ({ rows }) => {
    const { model, review, server, writes } = await fixture();
    model.toggle(review.notes[0], false);
    const decision = choose(model);
    server.afterPublish = rows;
    model.publishAll();
    await model.confirm();
    expect(decision.apply).not.toHaveBeenCalled();
    expect(review.decisionWithheld).toBe(true);
    expect(review.failure).toBe('draftReview.remainingChanged');
    expect(model.selected).toEqual([]);
    expect(model.summary).toBe('');
    expect(writes).toHaveBeenCalledOnce();
  },
);

it('keeps a failed selection private and retries only submitted drafts left unchanged by GitLab', async () => {
  const { model, review, server, writes } = await fixture();
  server.rows.push({ ...note, id: 14, note: 'Private' });
  await review.reload();
  model.toggle(review.notes[2], false);
  server.afterPublish = [
    note,
    server.rows[2],
    { ...note, id: 15, note: 'New' },
  ];
  model.publishAll();
  await model.confirm();
  expect(review.unpublished).toEqual(new Set([10]));
  expect(model.selected).toEqual([note]);
  server.afterPublish = server.rows.slice(1);
  model.publishAll();
  await model.confirm();
  expect(writes.mock.calls[1][1]).toMatch(/draft_notes\/10\/publish$/);
  expect(review.message).toBe('draftReview.published');
  expect(model.selected).toEqual([]);
});

it.each(['approve', 'requestChanges'] as const)(
  'only sends %s once after the complete publication is confirmed',
  async (kind) => {
    const { review, model, writes, published } = await fixture();
    const decision = choose(model, kind);
    model.publishAll();
    model.chooseDecision('comment');
    expect(model.decision).toBe(decision);
    model.cancel();
    expect(writes).not.toHaveBeenCalled();
    model.publishAll();
    const pending = Promise.withResolvers<boolean>();
    decision.apply.mockReturnValueOnce(pending.promise);
    const task = model.confirm();
    await vi.waitFor(() => expect(decision.apply).toHaveBeenCalledOnce());
    expect(review.saving).toBe(true);
    expect(review.notes).toEqual([]);
    model.close();
    expect(review.opened).toBe(true);
    await model.confirm();
    expect(writes).toHaveBeenCalledOnce();
    expect(decision.verify).toHaveBeenCalledTimes(2);
    const calls = decision.verify.mock.invocationCallOrder;
    expect(calls[0]).toBeLessThan(writes.mock.invocationCallOrder[0]);
    expect(calls[1]).toBeGreaterThan(writes.mock.invocationCallOrder[0]);
    expect(calls[1]).toBeLessThan(decision.apply.mock.invocationCallOrder[0]);
    pending.resolve(true);
    await task;
    expect(decision.apply).toHaveBeenCalledOnce();
    expect(published).toHaveBeenCalledOnce();
    expect(model.decision).toBeUndefined();
    expect(model.summary).toBe('');
    expect(review.message).toBe(
      kind === 'approve' ? 'draftReview.approved' : 'draftReview.requested',
    );
  },
);

it.each(['stale', 'failed', 'changed', 'command'] as const)(
  'retains the summary and skips all writes for %s before publication',
  async (reason) => {
    const { model, review, writes, published } = await fixture();
    const decision = choose(model);
    if (reason === 'stale') decision.verify.mockResolvedValueOnce(false);
    if (reason === 'failed')
      decision.verify.mockRejectedValueOnce(new Error('network'));
    if (reason === 'command') model.setSummary('/approve');
    model.publishAll();
    if (reason === 'changed') decision.current.mockReturnValue(false);
    await model.confirm();
    expect(model.summary).toBe(
      reason === 'command' ? '/approve' : 'Check passed',
    );
    expect(review.notes).toHaveLength(2);
    expect(writes).not.toHaveBeenCalled();
    expect(decision.apply).not.toHaveBeenCalled();
    expect(published).not.toHaveBeenCalled();
    if (reason === 'failed' || reason === 'stale')
      expect(review.failure).toBe('draftReview.revisionChanged');
  },
);

it.each([
  'partial',
  'failedRead',
  'newHead',
  'verifyError',
  'rejected',
  'network',
] as const)(
  'does not resubmit comments after %s while finishing a decision',
  async (reason) => {
    const { model, review, writes, server, published } = await fixture();
    const decision = choose(model);
    if (reason === 'partial') server.afterPublish = [note];
    if (reason === 'failedRead') server.failReadAfterPublish = true;
    if (reason === 'newHead')
      decision.verify.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    if (reason === 'verifyError')
      decision.verify
        .mockResolvedValueOnce(true)
        .mockRejectedValueOnce(new Error('network'));
    if (reason === 'rejected') decision.apply.mockResolvedValueOnce(false);
    if (reason === 'network')
      decision.apply.mockRejectedValueOnce(new Error('network'));
    model.publishAll();
    await model.confirm();
    expect(model.summary).toBe('');
    expect(model.decision).toBeUndefined();
    expect(review.decisionWithheld).toBe(
      reason === 'partial' || reason === 'failedRead',
    );
    expect(review.message).toBeUndefined();
    expect(published).toHaveBeenCalledOnce();
    if (reason === 'rejected' || reason === 'network') {
      expect(decision.apply).toHaveBeenCalledOnce();
      expect(review.problem).toBe('draftReview.decisionFailed');
    } else {
      expect(decision.apply).not.toHaveBeenCalled();
      if (reason === 'partial')
        expect(review.unpublished).toEqual(new Set([10]));
      else
        expect(review.problem).toBe(
          reason === 'failedRead'
            ? 'draftReview.readAfterPublishFailed'
            : 'draftReview.decisionSkipped',
        );
    }
    await model.confirm();
    expect(writes).toHaveBeenCalledOnce();
  },
);
