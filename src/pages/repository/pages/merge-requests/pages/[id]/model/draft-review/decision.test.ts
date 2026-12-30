import { afterEach, expect, it, vi } from 'vitest';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { request } from '@/shared/api/gitlab/endpoints/merge-requests/suggestions/fixture';
import type { MergeRequestDetailVM } from '../merge-request-detail';
import { captureDecision, decisionAllowed } from './decision';

function fixture() {
  const info = {
    mergeContext: {
      connection: {
        id: 'one',
        gitlabUrl: 'https://gitlab.example',
        gitToken: 'test',
        credentialsRevision: 'one',
      },
      project: { id: request.project_id },
      mergeRequestIid: request.iid,
    },
    mergeRequestDetail: {
      ...request,
      author: { id: 70, username: 'author', name: 'Author' },
    } as GitLabMergeRequestDC,
    mergeRequestApprovals: {
      current_user_can_approve: true,
      current_user_approved: false,
      current_user_requested_changes: false,
      approvals_available: true,
    },
    currentUserId: 21,
    currentUserQuery: { error: null as Error | null },
    canReviewCurrentHead: true,
    actionInProgress: null,
    approve: vi.fn(async () => true),
    requestChanges: vi.fn(async () => true),
  };
  const detail = {
    parentViewModel: { mrInfo: info },
    localChanges: { active: false },
    commits: { selectedId: null },
    merge: { isMerging: false },
  } as unknown as MergeRequestDetailVM;
  return { info, detail };
}
afterEach(() => vi.unstubAllGlobals());

it.each(['approve', 'requestChanges'] as const)(
  'binds %s to the selected head, target, viewer and credentials',
  async (kind) => {
    const { info, detail } = fixture();
    const decision = captureDecision(detail, kind)!;
    const signal = new AbortController().signal;
    const fetch = vi.fn(async (url: string) =>
      Response.json(
        url.endsWith('/approvals')
          ? { user_can_approve: true }
          : info.mergeRequestDetail,
      ),
    );
    vi.stubGlobal('fetch', fetch);
    expect(decision.head).toBe(request.sha);
    expect(await decision.verify(signal)).toBe(true);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/projects/17/merge_requests/7?'),
      expect.objectContaining({ cache: 'no-store' }),
    );
    expect(await decision.apply()).toBe(true);
    expect(info[kind]).toHaveBeenCalledOnce();
    info.canReviewCurrentHead = false;
    expect(await decision.apply()).toBe(false);
    info.canReviewCurrentHead = true;
    info.mergeRequestDetail.target_branch = 'release';
    expect(await decision.verify(signal)).toBe(false);
    info.mergeRequestDetail.target_branch = request.target_branch;
    info.currentUserId = 2;
    expect(decision.current()).toBe(false);
    info.currentUserId = 21;
    expect(decision.current()).toBe(true);
    info.mergeContext.connection.credentialsRevision = 'two';
    expect(await decision.verify(signal)).toBe(false);
    expect(await decision.apply()).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/projects/17/merge_requests/7/approvals'),
      expect.objectContaining({ cache: 'no-store' }),
    );
    expect(info[kind]).toHaveBeenCalledOnce();
  },
);

it.each([
  { draft: true },
  { work_in_progress: true },
  { rebase_in_progress: true },
  { state: 'closed' },
  { sha: 'd'.repeat(40) },
  { diff_refs: undefined },
  { diff_refs: { ...request.diff_refs, base_sha: 'd'.repeat(40) } },
  { source_project_id: 19 },
  { target_branch: 'release' },
  { id: 1 },
])('refuses a changed remote revision %o', async (patch) => {
  const { info, detail } = fixture();
  const decision = captureDecision(detail, 'approve')!;
  vi.stubGlobal('fetch', async (url: string) =>
    Response.json(
      url.endsWith('/approvals')
        ? { user_can_approve: true }
        : { ...info.mergeRequestDetail, ...patch },
    ),
  );
  expect(await decision.verify(new AbortController().signal)).toBe(false);
  expect(info.approve).not.toHaveBeenCalled();
});

it('rejects an interrupted or stale read before changing the review', async () => {
  const { info, detail } = fixture();
  const decision = captureDecision(detail, 'approve')!;
  const controller = new AbortController();
  const pending = Promise.withResolvers<Response>();
  vi.stubGlobal('fetch', async (url: string) =>
    url.endsWith('/approvals')
      ? Response.json({ user_can_approve: true })
      : pending.promise,
  );
  const task = decision.verify(controller.signal);
  info.mergeRequestDetail = { ...info.mergeRequestDetail, draft: true };
  pending.resolve(Response.json(request));
  expect(await task).toBe(false);
  controller.abort();
  expect(await decision.verify(controller.signal)).toBe(false);
});

it('does not offer decisions on commits, local changes, pending rebases, failed profiles or unavailable revisions', () => {
  const { info, detail } = fixture();
  for (const value of [
    { ...detail, localChanges: { active: true } },
    { ...detail, commits: { selectedId: 'abc' } },
    { ...detail, merge: { isMerging: true } },
  ])
    expect(
      captureDecision(value as unknown as MergeRequestDetailVM, 'approve'),
    ).toBeUndefined();
  info.currentUserQuery.error = new Error('offline');
  expect(captureDecision(detail, 'approve')).toBeUndefined();
  info.currentUserQuery.error = null;
  info.mergeRequestDetail.rebase_in_progress = true;
  expect(captureDecision(detail, 'approve')).toBeUndefined();
  info.mergeRequestDetail = {
    ...request,
    sha: 'short',
    diff_refs: { ...request.diff_refs, head_sha: 'short' },
  };
  expect(captureDecision(detail, 'approve')).toBeUndefined();
});

it('honours approval permissions, authorship and existing decisions', () => {
  const { info, detail } = fixture();
  info.mergeRequestApprovals.current_user_can_approve = false;
  expect(decisionAllowed(detail, 'approve')).toBe(false);
  expect(decisionAllowed(detail, 'requestChanges')).toBe(false);
  info.mergeRequestApprovals.current_user_can_approve = true;
  expect(decisionAllowed(detail, 'requestChanges')).toBe(true);
  info.mergeRequestApprovals.current_user_requested_changes = true;
  expect(decisionAllowed(detail, 'requestChanges')).toBe(false);
  info.mergeRequestApprovals.current_user_requested_changes = false;
  info.currentUserId = info.mergeRequestDetail.author!.id!;
  expect(decisionAllowed(detail, 'requestChanges')).toBe(false);
  info.currentUserId = 21;
  info.mergeRequestApprovals.current_user_approved = true;
  expect(decisionAllowed(detail, 'requestChanges')).toBe(true);
  expect(decisionAllowed(detail, 'approve')).toBe(false);
});

it('only replaces a previous approval while the same decision is still confirmed', async () => {
  const { info, detail } = fixture();
  info.mergeRequestApprovals.current_user_can_approve = false;
  info.mergeRequestApprovals.current_user_approved = true;
  const decision = captureDecision(detail, 'requestChanges')!;
  expect(decision.wasApproved).toBe(true);
  const signal = new AbortController().signal;
  let approved = true;
  vi.stubGlobal('fetch', async (url: string) =>
    Response.json(
      url.endsWith('/approvals')
        ? { user_has_approved: approved, user_can_approve: !approved }
        : info.mergeRequestDetail,
    ),
  );
  expect(await decision.verify(signal)).toBe(true);
  approved = false;
  expect(await decision.verify(signal)).toBe(false);
  info.mergeRequestApprovals.current_user_approved = false;
  info.mergeRequestApprovals.current_user_can_approve = true;
  expect(decision.current()).toBe(false);
  expect(await decision.apply()).toBe(false);
  expect(info.requestChanges).not.toHaveBeenCalled();
});

it.each([
  {},
  { user_can_approve: false },
  { user_can_approve: true, user_has_approved: true },
  { user_can_approve: true, approved_by: [{ user: { id: 21 } }] },
])(
  'rejects both outcomes after rights or an earlier decision changed: %o',
  async (rights) => {
    const { info, detail } = fixture();
    vi.stubGlobal('fetch', async (url: string) =>
      Response.json(
        url.endsWith('/approvals') ? rights : info.mergeRequestDetail,
      ),
    );
    for (const kind of ['approve', 'requestChanges'] as const) {
      const decision = captureDecision(detail, kind)!;
      expect(await decision.verify(new AbortController().signal)).toBe(false);
      expect(info[kind]).not.toHaveBeenCalled();
    }
  },
);
