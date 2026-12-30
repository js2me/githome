import {
  environmentManager,
  isServer,
  onlineManager,
} from '@tanstack/query-core';
import { observable, runInAction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gitlabApi } from '@/shared/api/gitlab';
import type {
  GitLabDiscussionDC,
  GitLabMergeRequestDC,
  GitLabMergeRequestVersionDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import { approveMergeRequest } from '@/shared/api/gitlab/endpoints/merge-requests/approvals/approve-merge-request';
import * as pushes from '@/shared/api/gitlab/endpoints/merge-requests/versions/compare-pushes';
import { mergeRequestDetailKey } from '@/shared/api/gitlab/queries/merge-requests/detail-key';
import { t } from '@/shared/lib/i18n';
import { resolveOwnThreadsOnApprovalKey } from '@/shared/lib/storage';
import type { Globals } from '@/shared/model/globals';
import { MrMerge } from './merge/mr-merge';
import { MrInfoModel } from './mr-info';

const project = {
  id: 42,
  path_with_namespace: 'group/project',
} as GitLabProjectDC;
const connection = {
  id: 'gitlab',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'test',
};
const headSha = (id: number) => id.toString(16).padStart(40, '0');
const makeVersion = (id: number): GitLabMergeRequestVersionDC => ({
  id,
  base_commit_sha: 'base',
  start_commit_sha: 'start',
  head_commit_sha: headSha(id),
  created_at: `2026-01-0${id}T00:00:00Z`,
});
const makeDiff = (id: number) =>
  Response.json({
    diff_files: [
      { old_path: 'same.ts', new_path: 'same.ts', diff: `+version ${id}` },
    ],
  });

const makeDiscussion = (
  id: string,
  authorId = 1,
  overrides: Partial<GitLabDiscussionDC['notes'][number]> = {},
): GitLabDiscussionDC => ({
  id,
  individual_note: false,
  notes: [
    {
      id: 1,
      body: id,
      author: { id: authorId },
      created_at: '2026-12-01T10:00:00Z',
      updated_at: '2026-12-01T10:00:00Z',
      resolvable: true,
      resolved: false,
      ...overrides,
    },
  ],
});

describe('merge request info', () => {
  let abortController: AbortController;
  let latestId: number;
  let title: string;
  let latestDiff: Promise<Response> | undefined;
  let versions: Promise<Response> | undefined;
  let diffRequests: number[];
  let versionRequests: number;
  let detailRequests: number;
  let approvalsResponse: Promise<Response> | undefined;
  let discussionsResponse: Promise<Response> | undefined;
  let discussions: GitLabDiscussionDC[];
  let paginatedDiscussions: boolean;
  let fullProjectAvailable: boolean;
  let hasDiffRefs: boolean;

  const getDiscussionsResponse = (url: URL) => {
    if (!paginatedDiscussions) {
      return discussionsResponse ?? Response.json(discussions);
    }

    return url.searchParams.get('page') === '2'
      ? Response.json(discussions.slice(-1))
      : Response.json(discussions.slice(0, -1), {
          headers: { 'X-Next-Page': '2' },
        });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    environmentManager.setIsServer(() => false);
    abortController = new AbortController();
    latestId = 2;
    title = 'Old title';
    latestDiff = undefined;
    versions = undefined;
    diffRequests = [];
    versionRequests = 0;
    detailRequests = 0;
    approvalsResponse = undefined;
    discussionsResponse = undefined;
    discussions = [];
    paginatedDiscussions = false;
    fullProjectAvailable = true;
    hasDiffRefs = true;
    const storage = new Map<string, string>();
    vi.stubGlobal('window', {});
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = new URL(String(input), connection.gitlabUrl);
        const path = url.pathname;
        if (path.endsWith('/versions')) {
          versionRequests++;
          return (
            versions ??
            Response.json(
              Array.from({ length: latestId }, (_, index) =>
                makeVersion(latestId - index),
              ),
            )
          );
        }
        if (path.endsWith('/diffs_batch.json')) {
          const id = url.searchParams.get('diff_id');
          diffRequests.push(id ? Number(id) : latestId);
          return id ? makeDiff(Number(id)) : (latestDiff ?? makeDiff(latestId));
        }
        if (path.endsWith('/merge_requests/13')) {
          detailRequests++;
          return Response.json({
            title,
            id: 81,
            iid: 13,
            project_id: project.id,
            author: { id: 2 },
            state: 'opened',
            updated_at: `${title}-${latestId}`,
            sha: headSha(latestId),
            diff_refs: hasDiffRefs
              ? {
                  base_sha: 'base',
                  start_sha: 'start',
                  head_sha: headSha(latestId),
                }
              : undefined,
          });
        }
        switch (path.split('/').at(-1)) {
          case 'user':
            return Response.json({ id: 1 });
          case 'approvals':
            return (
              approvalsResponse ??
              Response.json({ user_can_approve: true, approved_by: [] })
            );
          case 'award_emoji':
            return Response.json([]);
          case 'discussions':
            return getDiscussionsResponse(url);
          case 'reviewers':
            return Response.json([]);
        }
        throw new Error(`Unexpected request to ${path}`);
      }),
    );
  });

  afterEach(() => {
    abortController.abort();
    queryClient.clear();
    onlineManager.setOnline(true);
    environmentManager.setIsServer(() => isServer);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const openMr = async (
    offline?: Globals['offline'],
    requestedVersion?: number,
    comparison?: { from: () => number | null; hide: () => boolean },
  ) => {
    const model = new MrInfoModel({
      globals: {
        stores: { settings: { activeConnection: connection } },
        offline,
      } as Globals,
      getRequestedVersionId: () => requestedVersion ?? null,
      getCompareVersionId: comparison?.from,
      getIgnoreWhitespace: comparison?.hide,
      abortSignal: abortController.signal,
      target: () => ({ projectId: project.id, mergeRequestIid: 13 }),
      params: () => fullProjectAvailable && { project, mergeRequestIid: 13 },
    });
    await vi.advanceTimersByTimeAsync(0);
    return model;
  };

  const openMerge = async () => {
    approvalsResponse = Promise.resolve(
      Response.json({ user_can_approve: true, approved_by: [] }),
    );
    const info = await openMr();
    const options = {
      diffHeadSha: headSha(2),
      availableAutoMergeStrategies: ['merge_when_checks_pass'],
      userPermissions: { canMerge: true, removeSourceBranch: true },
      headPipeline: {
        id: 'gid://gitlab/Ci::Pipeline/56',
        project: { fullPath: 'fork/project' },
        status: 'RUNNING',
        cancelable: true,
        userPermissions: { cancelPipeline: true },
      },
      mergeable: false,
      mergeOngoing: false,
      autoMergeEnabled: false,
      squashOnMerge: true,
      squashReadOnly: true,
      shouldRemoveSourceBranch: true,
      forceRemoveSourceBranch: false,
      commitCount: 1,
      defaultMergeCommitMessage: null,
      defaultSquashCommitMessage: null,
      mergeRequestsFfOnlyEnabled: false,
      mergeError: null,
    };
    const load = vi
      .spyOn(gitlabApi, 'getMergeOptions')
      .mockResolvedValue(options);
    const approve = vi
      .spyOn(gitlabApi, 'approveMergeRequest')
      .mockResolvedValue();
    const cancel = vi
      .spyOn(gitlabApi, 'cancelPipeline')
      .mockResolvedValue({ id: 56, status: 'canceled' } as Awaited<
        ReturnType<typeof gitlabApi.cancelPipeline>
      >);
    const send = vi.spyOn(gitlabApi, 'mergeMergeRequest').mockResolvedValue({
      state: 'opened',
      merge_when_pipeline_succeeds: true,
    });
    const merge = new MrMerge(info, abortController.signal);
    await merge.open();
    expect(merge.approve).toBe(false);
    expect(merge.cancelPipeline).toBe(false);
    expect(merge.canApprove).toBe(true);
    expect(merge.pipeline?.id).toBe(56);
    return { info, merge, load, options, approve, cancel, send };
  };

  it.each([
    { diff_refs: null },
    { sha: headSha(3) },
    {
      sha: 'branch',
      diff_refs: { head_sha: 'branch', base_sha: 'base', start_sha: 'start' },
    },
    { rebase_in_progress: true },
    { project_id: 43 },
    { iid: 14 },
    { state: 'closed' },
    { draft: true },
  ])(
    'refuses direct decisions for an unverified head (%o)',
    async (overrides) => {
      const info = await openMr();
      expect(info.canApproveCurrentHead).toBe(true);
      const approve = vi.spyOn(gitlabApi, 'approveMergeRequest');
      const request = vi.spyOn(gitlabApi, 'requestMergeRequestChanges');
      queryClient.setQueryData(
        mergeRequestDetailKey(connection, project.id, 13),
        {
          ...info.mergeRequestDetail,
          ...overrides,
        },
      );
      await vi.advanceTimersByTimeAsync(0);
      expect(info.canApproveCurrentHead).toBe(false);
      expect(info.canRequestCurrentChanges).toBe(false);
      expect(await info.approve()).toBe(false);
      expect(await info.requestChanges()).toBe(false);
      expect(approve).not.toHaveBeenCalled();
      expect(request).not.toHaveBeenCalled();
    },
  );

  it('never sends a SHA-less approval or treats a branch name as a commit', async () => {
    for (const sha of [
      '',
      ' ',
      'refs/heads/main',
      'a'.repeat(39),
      'z'.repeat(40),
    ])
      await expect(
        approveMergeRequest(connection, project, 13, { sha }),
      ).rejects.toMatchObject({ key: 'review.latestVersionRequired' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('uses the reviewed SHA in the POST and asks GitLab to expose the rebase state', async () => {
    const info = await openMr();
    expect(
      vi
        .mocked(fetch)
        .mock.calls.some(([url]) =>
          String(url).includes('include_rebase_in_progress=true'),
        ),
    ).toBe(true);
    const forward = fetch;
    const send = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input).endsWith('/approve')
        ? Response.json({ approved: true })
        : forward(input, init),
    );
    vi.stubGlobal('fetch', send);
    expect(await info.approve()).toBe(true);
    const approvals = send.mock.calls.filter(([url]) =>
      String(url).endsWith('/approve'),
    );
    expect(approvals).toHaveLength(1);
    expect(approvals[0][1]?.method).toBe('POST');
    expect(JSON.parse(String(approvals[0][1]?.body))).toEqual({
      sha: headSha(2),
    });
  });

  it('does not approve or request changes without permission and never requests changes from the author themself', async () => {
    approvalsResponse = Promise.resolve(
      Response.json({ user_can_approve: false, approved_by: [] }),
    );
    const info = await openMr();
    const approve = vi.spyOn(gitlabApi, 'approveMergeRequest');
    const request = vi.spyOn(gitlabApi, 'requestMergeRequestChanges');
    expect(await info.approve()).toBe(false);
    expect(await info.requestChanges()).toBe(false);
    approvalsResponse = Promise.resolve(
      Response.json({ user_can_approve: true, approved_by: [] }),
    );
    await info.mergeRequestApprovalsQuery.invalidate();
    queryClient.setQueryData(
      mergeRequestDetailKey(connection, project.id, 13),
      {
        ...info.mergeRequestDetail,
        author: { id: 1 },
      },
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(info.canApproveCurrentHead).toBe(true);
    expect(await info.requestChanges()).toBe(false);
    expect(approve).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    'passes prior approval state to the change request and rechecks head before writing (%s)',
    async (prior) => {
      approvalsResponse = Promise.resolve(
        Response.json({
          user_can_approve: !prior,
          user_has_approved: prior,
          approved_by: [],
        }),
      );
      const info = await openMr();
      const request = vi
        .spyOn(gitlabApi, 'requestMergeRequestChanges')
        .mockImplementation(
          async (_connection, _project, _iid, _signal, beforeWrite) => {
            latestId = 3;
            await beforeWrite?.();
          },
        );
      expect(info.canRequestCurrentChanges).toBe(true);
      expect(await info.requestChanges()).toBe(false);
      expect(request).toHaveBeenCalledExactlyOnceWith(
        connection,
        project,
        13,
        abortController.signal,
        expect.any(Function),
        prior,
      );
      expect(info.reviewActionError).toBe(t('review.latestVersionRequired'));
    },
  );

  it('requires returning from a local patch or one commit to decide on the entire MR', async () => {
    const { info, merge, approve } = await openMerge();
    runInAction(() => {
      info.viewingOtherDiff = true;
    });
    expect(info.canApproveCurrentHead).toBe(false);
    expect(info.canRequestCurrentChanges).toBe(false);
    expect(merge.canOpenFromShortcut).toBe(false);
    expect(merge.mode).toBeNull();
    expect(await info.approve()).toBe(false);
    expect(approve).not.toHaveBeenCalled();
    runInAction(() => {
      info.viewingOtherDiff = false;
    });
    expect(info.canApproveCurrentHead).toBe(true);
    expect(info.canRequestCurrentChanges).toBe(true);
  });

  it('requires the latest version for approval, change requests and merge, including an already open dialog', async () => {
    const { info, merge, approve, cancel, send } = await openMerge();
    const changes = vi.spyOn(gitlabApi, 'requestMergeRequestChanges');
    info.selectDiffVersion(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(info.gitDiff.showingPreviousDiff).toBe(false);
    expect(info.gitDiff.requiresLatestVersion).toBe(true);
    expect(info.canReviewCurrentHead).toBe(false);
    expect(merge.canOpen).toBe(false);
    expect(merge.canOpenFromShortcut).toBe(false);
    expect(merge.mode).toBeNull();
    expect(merge.unavailableReason).toBe('review.latestVersionRequired');
    expect(await info.approve()).toBe(false);
    expect(await info.requestChanges()).toBe(false);
    await merge.confirm();
    expect(await info.merge({ sha: headSha(2), squash: false })).toBe(false);
    expect(approve).not.toHaveBeenCalled();
    expect(changes).not.toHaveBeenCalled();
    expect(cancel).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    info.selectDiffVersion(null);
    await vi.advanceTimersByTimeAsync(0);
    expect(info.canReviewCurrentHead).toBe(true);
    expect(merge.canOpen).toBe(true);
    expect(merge.mode).toBe('MERGE_WHEN_CHECKS_PASS');
  });

  it('separates comparisons, filtered rows and the MR cache, and never submits a comment on derived positions', async () => {
    const from = observable.box<number | null>(1);
    const hide = observable.box(false);
    const older = { ...makeVersion(1), head_commit_sha: 'a'.repeat(40) };
    const latest = { ...makeVersion(2), head_commit_sha: 'b'.repeat(40) };
    versions = Promise.resolve(Response.json([latest, older]));
    const patch = {
      old_path: 'same.ts',
      new_path: 'same.ts',
      new_file: false,
      renamed_file: false,
      deleted_file: false,
      diff: '@@ -1 +1 @@\n-old()\n+ old()',
    };
    const compare = vi
      .spyOn(pushes, 'comparePushes')
      .mockResolvedValue([patch]);
    const info = await openMr(undefined, 2, {
      from: () => from.get(),
      hide: () => hide.get(),
    });
    const { gitDiff } = info;
    const key = gitDiff.revision;
    expect(key).toContain('compare');
    expect(key).not.toBe(gitDiff.getRevisionForVersion(latest));
    expect(gitDiff.reviewDiff).toMatchObject({
      baseRef: older.head_commit_sha,
      headRef: latest.head_commit_sha,
      changes: [patch],
    });
    expect(info.detailView?.canCommentOnDiff).toBe(false);
    expect(info.canReviewCurrentHead).toBe(false);
    expect(
      await info.submitDiffComment({
        body: 'unsafe',
        oldPath: 'same.ts',
        newPath: 'same.ts',
        oldLine: null,
        newLine: 1,
      }),
    ).toBe(false);
    expect(await info.approve()).toBe(false);
    expect(await info.requestChanges()).toBe(false);
    runInAction(() => hide.set(true));
    expect(gitDiff.revision).toBe(key);
    expect(gitDiff.reviewDiff?.changes).toEqual([]);
    expect(gitDiff.hiddenWhitespaceFiles).toBe(1);
    expect(gitDiff.changes).toEqual([patch]);
    runInAction(() => hide.set(false));
    expect(gitDiff.reviewDiff?.changes).toEqual([patch]);
    expect(compare).toHaveBeenCalledOnce();
    expect(diffRequests).toEqual([]);
    runInAction(() => from.set(101));
    await vi.advanceTimersByTimeAsync(0);
    expect(gitDiff.revision).toBe('');
    expect(gitDiff.reviewDiff).toBeNull();
    expect(info.canReviewCurrentHead).toBe(false);
    expect(compare).toHaveBeenCalledOnce();
    runInAction(() => from.set(null));
    await vi.advanceTimersByTimeAsync(0);
    expect(gitDiff.revision).toBe(gitDiff.getRevisionForVersion(latest));
    expect(gitDiff.reviewDiff?.changes[0].diff).toBe('+version 2');
    expect(diffRequests).toEqual([2]);
  });

  it('keeps the correct head available for decisions while filtering whitespace on the live MR', async () => {
    const hide = observable.box(true);
    const info = await openMr(undefined, undefined, {
      from: () => null,
      hide: () => hide.get(),
    });
    expect(info.canReviewCurrentHead).toBe(true);
    expect(info.detailView?.canCommentOnDiff).toBe(false);
    runInAction(() => hide.set(false));
    expect(info.detailView?.canCommentOnDiff).toBe(true);
    expect(diffRequests).toEqual([2]);
  });

  it('checks pinned links against the actual head even before a refreshed version list arrives', async () => {
    const info = await openMr(undefined, 2);
    expect(info.gitDiff.requiresLatestVersion).toBe(false);
    expect(info.canReviewCurrentHead).toBe(true);
    const pending = Promise.withResolvers<Response>();
    latestId = 3;
    versions = pending.promise;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(info.gitDiff.versions[0].id).toBe(2);
    expect(info.gitDiff.requiresLatestVersion).toBe(true);
    expect(info.canReviewCurrentHead).toBe(false);
    pending.resolve(Response.json([makeVersion(3), makeVersion(2)]));
    await vi.advanceTimersByTimeAsync(0);
    expect(info.gitDiff.requiresLatestVersion).toBe(true);
  });

  it('blocks review when a requested diff cannot be verified or has the wrong base', async () => {
    versions = Promise.resolve(
      Response.json([{ ...makeVersion(2), base_commit_sha: 'other' }]),
    );
    const differentBase = await openMr(undefined, 2);
    expect(differentBase.gitDiff.requiresLatestVersion).toBe(true);
    const missing = await openMr(undefined, 500);
    expect(missing.selectedDiffVersionId).toBeNull();
    expect(missing.gitDiff.requiresLatestVersion).toBe(true);
    expect(missing.canReviewCurrentHead).toBe(false);
  });

  it.each([true, false])(
    'approves and cancels before merging with refreshed mergeability %s',
    async (ready) => {
      const { merge, load, options, approve, cancel, send } = await openMerge();
      load.mockResolvedValueOnce(
        ready
          ? { ...options, mergeable: true, availableAutoMergeStrategies: [] }
          : options,
      );
      runInAction(() => {
        merge.approve = true;
        merge.cancelPipeline = true;
      });
      await Promise.all([merge.confirm(), merge.confirm()]);
      expect(approve).toHaveBeenCalledWith(connection, project, 13, {
        sha: headSha(2),
      });
      expect(cancel).toHaveBeenCalledWith(connection, 'fork/project', 56);
      expect(approve).toHaveBeenCalledBefore(cancel);
      expect(load.mock.invocationCallOrder[1]).toBeGreaterThan(
        cancel.mock.invocationCallOrder[0]!,
      );
      expect(send).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledWith(
        connection,
        'group/project',
        13,
        expect.objectContaining({
          sha: headSha(2),
          squash: true,
          shouldRemoveSourceBranch: true,
          strategy: ready ? undefined : 'MERGE_WHEN_CHECKS_PASS',
        }),
      );
    },
  );

  it('drops cancellation when a refreshed pipeline replaces the selected one', async () => {
    const { merge, load, options, cancel, send, approve } = await openMerge();
    runInAction(() => {
      merge.cancelPipeline = true;
    });
    load.mockResolvedValueOnce({
      ...options,
      headPipeline: {
        ...options.headPipeline,
        id: 'gid://gitlab/Ci::Pipeline/57',
      },
    });
    await merge.refresh();
    expect(merge.cancelPipeline).toBe(false);
    await merge.confirm();
    expect(approve).not.toHaveBeenCalled();
    expect(cancel).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('hides cancellation without pipeline permissions', async () => {
    const { merge, load, options } = await openMerge();
    load.mockResolvedValueOnce({
      ...options,
      headPipeline: {
        ...options.headPipeline,
        userPermissions: { cancelPipeline: false },
      },
    });
    await merge.refresh();
    expect(merge.pipeline).toBeNull();
  });

  it('keeps a successful approval unchecked when cancellation fails', async () => {
    const { merge, cancel, send } = await openMerge();
    cancel.mockRejectedValueOnce(new Error('Cancel failed'));
    runInAction(() => {
      merge.approve = true;
      merge.cancelPipeline = true;
    });
    await merge.confirm();
    expect(merge.approve).toBe(false);
    expect(merge.error).toBe('Cancel failed');
    expect(send).not.toHaveBeenCalled();
  });

  it('stops on a failed approval and displays the error', async () => {
    const { merge, approve, cancel, send } = await openMerge();
    approve.mockRejectedValueOnce(new Error('Approval failed'));
    runInAction(() => {
      merge.approve = true;
      merge.cancelPipeline = true;
    });
    await merge.confirm();
    expect(merge.error).toBe('Approval failed');
    expect(cancel).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('does not merge a new revision after canceling the selected pipeline', async () => {
    const { merge, load, options, approve, cancel, send } = await openMerge();
    load.mockResolvedValueOnce({ ...options, diffHeadSha: headSha(3) });
    runInAction(() => {
      merge.cancelPipeline = true;
    });
    await merge.confirm();
    expect(approve).not.toHaveBeenCalled();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
    expect(merge.error).toBe(t('review.mergeChecksNotPassed'));
  });

  it('keeps cached review data on proxy failures but surfaces a permission error', async () => {
    discussions = [makeDiscussion('cached')];
    approvalsResponse = Promise.resolve(
      Response.json({ approvals_required: 2, approved_by: [] }),
    );
    const model = await openMr();
    const before = model.detailView;
    let status = 502;
    vi.stubGlobal('fetch', async () => new Response(null, { status }));
    const refresh = async () => {
      const result = queryClient.refetchQueries({ type: 'active' });
      await vi.advanceTimersByTimeAsync(8_000);
      await result;
    };
    await refresh();
    expect(model.connectionFailed).toBe(true);
    expect(model.showLoadError).toBe(false);
    expect(model.detailView).toEqual(before);
    expect(model.currentUserId).toBe(1);
    expect(model.gitDiff.reviewDiff?.changes[0].diff).toBe('+version 2');
    expect(model.canReviewCurrentHead).toBe(false);

    status = 403;
    await refresh();
    expect(model.connectionFailed).toBe(false);
    expect(model.showLoadError).toBe(true);
    expect(model.errorMessage).toContain('403');
    expect(model.currentUserId).toBeNull();
  });

  it('restores a previous patch for reading even without project metadata, never for another version or for approval', async () => {
    const first = await openMr();
    const saved = first.gitDiff.reviewDiff!;
    const detail = first.mergeRequestDetail!;
    const offline = { latestDiff: () => saved, hasFailedReads: () => false };
    abortController.abort();
    abortController = new AbortController();
    queryClient.clear();
    onlineManager.setOnline(false);
    fullProjectAvailable = false;
    queryClient.setQueryData(
      mergeRequestDetailKey(connection, project.id, 13),
      {
        ...detail,
        sha: headSha(3),
        diff_refs: { ...detail.diff_refs, head_sha: headSha(3) },
      },
    );
    const reopened = await openMr(offline);
    expect(reopened.gitDiff.reviewDiff).toEqual(saved);
    expect(reopened.gitDiff.showingPreviousDiff).toBe(true);
    expect(reopened.mergeRequestChanges).toBeNull();
    expect(reopened.detailView).toMatchObject({
      changesError: null,
      canCommentOnDiff: false,
      isPreparingDiffs: false,
    });
    const approve = vi.spyOn(gitlabApi, 'approveMergeRequest');
    const requestChanges = vi.spyOn(gitlabApi, 'requestMergeRequestChanges');
    await expect(reopened.approve()).resolves.toBe(false);
    await expect(reopened.requestChanges()).resolves.toBe(false);
    expect(approve).not.toHaveBeenCalled();
    expect(requestChanges).not.toHaveBeenCalled();
    const history = await openMr(offline, 1);
    expect(history.gitDiff.reviewDiff).toBeNull();
    expect(history.changesErrorMessage).toBe(t('connection.diffNotCached'));
  });

  it('distinguishes a failed first diff fetch from a loading or empty diff', async () => {
    latestDiff = Promise.resolve(new Response(null, { status: 502 }));
    const fetch = globalThis.fetch;
    vi.stubGlobal('fetch', (input: string, options?: RequestInit) =>
      /\/diffs\?|\/repository\/compare/.test(input)
        ? Promise.resolve(new Response(null, { status: 502 }))
        : fetch(input, options),
    );
    const model = await openMr();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(model.gitDiff.reviewDiff).toBeNull();
    expect(model.canReviewCurrentHead).toBe(false);
    expect(model.detailView?.isPreparingDiffs).toBe(false);
    expect(model.changesErrorMessage).toBe(t('connection.diffNotCached'));
    vi.stubGlobal('fetch', fetch);
    latestDiff = undefined;
    await queryClient.refetchQueries({ type: 'active' });
    expect(model.gitDiff.reviewDiff?.changes[0].diff).toBe('+version 2');
    expect(model.changesErrorMessage).toBeNull();
  });

  it('reads saved source and image content offline and ends an uncached expansion immediately', async () => {
    const model = await openMr();
    const source = vi
      .spyOn(gitlabApi, 'getRepositoryFileContent')
      .mockResolvedValue('');
    const blob = new Blob(['image']);
    const image = vi
      .spyOn(gitlabApi, 'getRepositoryFileImage')
      .mockResolvedValue(blob);
    const { signal } = abortController;
    await model.loadDiffFileContent('file.ts', 'head');
    await model.gitDiff.loadFileImage('file.png', 'head', signal);
    onlineManager.setOnline(false);
    await expect(model.loadDiffFileContent('file.ts', 'head')).resolves.toBe(
      '',
    );
    await expect(
      model.gitDiff.loadFileImage('file.png', 'head', signal),
    ).resolves.toBe(blob);
    await expect(model.loadDiffFileContent('file.ts', 'other')).rejects.toThrow(
      t('connection.offline'),
    );
    await expect(
      model.gitDiff.loadFileImage('other.png', 'head', signal),
    ).rejects.toThrow(t('connection.offline'));
    expect(source).toHaveBeenCalledOnce();
    expect(image).toHaveBeenCalledOnce();
  });

  it('resolves only open, resolvable threads started by the approving user', async () => {
    resolveOwnThreadsOnApprovalKey.value = true;
    paginatedDiscussions = true;
    const others = makeDiscussion('others', 2);
    others.notes.push({ ...others.notes[0], id: 2, author: { id: 1 } });
    const mine = makeDiscussion('mine');
    const remaining = makeDiscussion('later-page');
    discussions = [
      mine,
      others,
      makeDiscussion('already-resolved', 1, { resolved: true }),
      makeDiscussion('not-resolvable', 1, { resolvable: false }),
      makeDiscussion('no-permission', 1, { can_toggle_resolution: false }),
      makeDiscussion('system-note', 1, { system: true }),
      remaining,
    ];
    const model = await openMr();
    runInAction(() => {
      model.locallyCreatedDiscussionsKey = '42:13';
      model.locallyCreatedDiscussions = [mine];
    });
    const approval = Promise.withResolvers<void>();
    const approve = vi
      .spyOn(gitlabApi, 'approveMergeRequest')
      .mockReturnValue(approval.promise);
    const fetchAll = vi.spyOn(gitlabApi, 'getMergeRequestDiscussions');
    const resolve = vi
      .spyOn(gitlabApi, 'resolveMergeRequestDiscussion')
      .mockImplementation(async (_connection, _project, _iid, id) => {
        const discussion = makeDiscussion(id, 1, { resolved: true });
        discussions = discussions.map((item) =>
          item.id === id ? discussion : item,
        );
        return discussion;
      });

    const action = model.approve();
    expect(approve).toHaveBeenCalledExactlyOnceWith(connection, project, 13, {
      sha: headSha(2),
    });
    expect(fetchAll).not.toHaveBeenCalled();
    expect(resolve).not.toHaveBeenCalled();
    approval.resolve();
    await expect(action).resolves.toBe(true);

    expect(fetchAll).toHaveBeenCalledExactlyOnceWith(connection, project, 13);
    expect(resolve).toHaveBeenCalledTimes(2);
    expect(resolve).toHaveBeenCalledWith(connection, project, 13, 'mine', true);
    expect(resolve).toHaveBeenCalledWith(
      connection,
      project,
      13,
      'later-page',
      true,
    );
    expect(
      model.mergeRequestDiscussions?.find(({ id }) => id === 'mine')?.notes[0]
        .resolved,
    ).toBe(true);
    expect(model.reviewActionError).toBe('');
  });

  it.each([false, true])(
    'does not load discussions if auto-resolve is disabled or approval fails (failure: %s)',
    async (fails) => {
      resolveOwnThreadsOnApprovalKey.value = fails;
      const model = await openMr();
      const approve = vi.spyOn(gitlabApi, 'approveMergeRequest');
      if (fails) approve.mockRejectedValue(new Error('Could not approve'));
      else approve.mockResolvedValue(undefined);
      const fetchAll = vi.spyOn(gitlabApi, 'getMergeRequestDiscussions');
      const resolve = vi.spyOn(gitlabApi, 'resolveMergeRequestDiscussion');

      await expect(model.approve()).resolves.toBe(!fails);
      expect(fetchAll).not.toHaveBeenCalled();
      expect(resolve).not.toHaveBeenCalled();
    },
  );

  it('keeps approval and attempts the other threads when one resolution fails', async () => {
    resolveOwnThreadsOnApprovalKey.value = true;
    discussions = [makeDiscussion('first'), makeDiscussion('second')];
    const model = await openMr();
    vi.spyOn(gitlabApi, 'approveMergeRequest').mockResolvedValue(undefined);
    const resolve = vi
      .spyOn(gitlabApi, 'resolveMergeRequestDiscussion')
      .mockRejectedValueOnce(new Error('Could not resolve'))
      .mockResolvedValueOnce(makeDiscussion('second', 1, { resolved: true }));

    await expect(model.approve()).resolves.toBe(true);
    expect(resolve).toHaveBeenCalledTimes(2);
    expect(model.reviewActionError).toBe(
      t('review.approvedButCouldNotResolveOwnThreads'),
    );
    expect(model.actionInProgress).toBeNull();
  });

  it('uses the MR already fetched by URL without waiting for project metadata, approvals or discussions', async () => {
    const approvals = Promise.withResolvers<Response>();
    const discussions = Promise.withResolvers<Response>();
    approvalsResponse = approvals.promise;
    discussionsResponse = discussions.promise;
    fullProjectAvailable = false;
    queryClient.setQueryData<GitLabMergeRequestDC>(
      mergeRequestDetailKey(connection, project.id, 13),
      { title: 'MR loaded from link' } as GitLabMergeRequestDC,
    );

    const model = await openMr();
    expect(model.detailView).toMatchObject({
      mergeRequest: { title: 'MR loaded from link' },
      approvals: null,
      discussions: null,
    });
    expect(model.isLoading).toBe(false);
    expect(detailRequests).toBe(0);

    approvals.resolve(Response.json({ approved_by: [] }));
    discussions.resolve(Response.json([]));
    await vi.advanceTimersByTimeAsync(0);
    expect(model.detailView).toMatchObject({
      mergeRequest: { title: 'MR loaded from link' },
      approvals: { approved_by: [] },
      discussions: [],
    });
    expect(detailRequests).toBe(0);
  });

  it('shows an uncached MR as soon as its detail loads even if secondary requests are pending', async () => {
    const approvals = Promise.withResolvers<Response>();
    const discussions = Promise.withResolvers<Response>();
    approvalsResponse = approvals.promise;
    discussionsResponse = discussions.promise;

    const model = await openMr();
    expect(detailRequests).toBe(1);
    expect(model.detailView).toMatchObject({
      mergeRequest: { title: 'Old title' },
      approvals: null,
      discussions: null,
    });

    approvals.resolve(Response.json({ approved_by: [] }));
    discussions.resolve(Response.json([]));
    await vi.advanceTimersByTimeAsync(0);
  });

  it('refreshes latest diff and versions after a push without reopening the MR', async () => {
    const model = await openMr();
    const initialRevision = model.detailView?.diffRevision;
    expect(model.detailView?.changes[0]?.diff).toBe('+version 2');

    title = 'New title';
    await vi.advanceTimersByTimeAsync(20_000);
    expect(model.detailView?.mergeRequest.title).toBe('New title');
    expect(model.detailView?.diffRevision).toBe(initialRevision);
    expect(diffRequests).toEqual([2]);
    expect(versionRequests).toBe(1);

    latestId = 3;
    const pending = Promise.withResolvers<Response>();
    latestDiff = pending.promise;
    await vi.advanceTimersByTimeAsync(20_000);

    expect(model.detailView).toMatchObject({
      mergeRequest: { diff_refs: { head_sha: headSha(3) } },
      isPreparingDiffs: true,
      canCommentOnDiff: false,
      changes: [],
      diffVersions: [{ id: 3 }, { id: 2 }, { id: 1 }],
    });
    expect(model.detailView?.diffRevision).not.toBe(initialRevision);
    expect(model.gitDiff.reviewDiff).toMatchObject({
      revision: initialRevision,
      headRef: headSha(2),
      changes: [{ diff: '+version 2' }],
    });
    expect(diffRequests).toEqual([2, 3]);

    pending.resolve(makeDiff(3));
    await vi.advanceTimersByTimeAsync(0);
    expect(model.detailView?.changes[0]?.diff).toBe('+version 3');
    expect(model.detailView?.canCommentOnDiff).toBe(true);
    expect(model.gitDiff.reviewDiff).toMatchObject({
      revision: model.detailView?.diffRevision,
      headRef: headSha(3),
      changes: [{ diff: '+version 3' }],
    });
  });

  it('keeps the same diff for metadata updates when GitLab supplies only the head SHA', async () => {
    hasDiffRefs = false;
    const model = await openMr();
    const revision = model.gitDiff.reviewDiff?.revision;
    expect(revision).toBeTruthy();

    title = 'New title';
    await vi.advanceTimersByTimeAsync(20_000);
    expect(model.detailView?.mergeRequest.title).toBe('New title');
    expect(model.gitDiff.reviewDiff?.revision).toBe(revision);
    expect(diffRequests).toEqual([2]);
  });

  it('keeps an explicitly selected historical diff while GitLab returns a new latest version', async () => {
    const model = await openMr();
    model.selectDiffVersion(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(model.detailView?.changes[0]?.diff).toBe('+version 1');
    const historicalRevision = model.detailView?.diffRevision;

    latestId = 3;
    const pending = Promise.withResolvers<Response>();
    versions = pending.promise;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(model.detailView?.selectedDiffVersion?.head_commit_sha).toBe(
      headSha(1),
    );
    expect(model.detailView?.diffVersions.map(({ id }) => id)).toEqual([2, 1]);
    expect(model.detailView?.diffRevision).toBe(historicalRevision);
    expect(model.detailView?.changes[0]?.diff).toBe('+version 1');
    expect(diffRequests).toEqual([2, 1]);

    pending.resolve(
      Response.json([makeVersion(3), makeVersion(2), makeVersion(1)]),
    );
    model.selectDiffVersion(null);
    await vi.advanceTimersByTimeAsync(0);
    expect(model.detailView?.changes[0]?.diff).toBe('+version 3');
    expect(diffRequests).toEqual([2, 1, 3]);
  });

  it("does not replace a newer diff when a previous revision's request finishes late", async () => {
    const model = await openMr();
    latestId = 3;
    const pending = Promise.withResolvers<Response>();
    latestDiff = pending.promise;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(model.detailView?.isPreparingDiffs).toBe(true);

    latestId = 4;
    latestDiff = undefined;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(model.detailView?.changes[0]?.diff).toBe('+version 4');

    pending.resolve(makeDiff(3));
    await vi.advanceTimersByTimeAsync(0);
    expect(model.detailView?.changes[0]?.diff).toBe('+version 4');
    expect(diffRequests).toEqual([2, 3, 4]);
  });

  it('preserves Markdown indentation and line breaks in GitLab comments, replies and edits', async () => {
    const model = await openMr();
    const body = '    /approve\n    /close  \n';
    const empty = '   \n\t';
    const thread = makeDiscussion('thread');
    const general = vi
      .spyOn(gitlabApi, 'createMergeRequestDiscussion')
      .mockResolvedValue(thread);
    const inline = vi
      .spyOn(gitlabApi, 'createMergeRequestDiffDiscussion')
      .mockResolvedValue(thread);
    const reply = vi
      .spyOn(gitlabApi, 'createMergeRequestDiscussionNote')
      .mockResolvedValue(thread.notes[0]);
    const edit = vi
      .spyOn(gitlabApi, 'updateMergeRequestDiscussionNote')
      .mockResolvedValue(thread.notes[0]);
    const position = {
      oldPath: 'same.ts',
      newPath: 'same.ts',
      oldLine: null,
      newLine: 1,
    };

    expect(await model.submitMrComment(empty)).toBe(false);
    expect(await model.submitDiffComment({ ...position, body: empty })).toBe(
      false,
    );
    expect(await model.replyToDiscussion('thread', empty)).toBe(false);
    expect(await model.updateDiscussionNote('thread', 1, empty)).toBe(false);
    expect(await model.submitMrComment(body)).toBe(true);
    expect(await model.submitDiffComment({ ...position, body })).toBe(true);
    expect(await model.replyToDiscussion('thread', body)).toBe(true);
    expect(await model.updateDiscussionNote('thread', 1, body)).toBe(true);

    expect(general).toHaveBeenCalledExactlyOnceWith(
      connection,
      project,
      13,
      body,
    );
    expect(inline).toHaveBeenCalledExactlyOnceWith(
      connection,
      project,
      13,
      expect.any(Object),
      { ...position, body },
      undefined,
    );
    expect(reply).toHaveBeenCalledExactlyOnceWith(
      connection,
      project,
      13,
      'thread',
      body,
    );
    expect(edit).toHaveBeenCalledExactlyOnceWith(
      connection,
      project,
      13,
      'thread',
      1,
      body,
    );
  });

  it.each([true, false])(
    'keeps the posted reply if reopening fails or is not permitted (permitted: %s)',
    async (canReopen) => {
      const note = {
        id: 1,
        body: 'Resolved thread',
        created_at: '2026-12-01T10:00:00Z',
        updated_at: '2026-12-01T10:00:00Z',
        resolvable: true,
        resolved: true,
        can_toggle_resolution: canReopen,
      };
      discussions = [{ id: 'thread', individual_note: false, notes: [note] }];
      const model = await openMr();
      const post = vi
        .spyOn(gitlabApi, 'createMergeRequestDiscussionNote')
        .mockResolvedValue({ ...note, id: 2, body: 'Follow-up' });
      const reopen = vi
        .spyOn(gitlabApi, 'resolveMergeRequestDiscussion')
        .mockRejectedValue(new Error('Could not reopen'));

      await expect(
        model.replyToDiscussionAndReopen('thread', ' Follow-up '),
      ).resolves.toBe(true);

      expect(post).toHaveBeenCalledExactlyOnceWith(
        connection,
        project,
        13,
        'thread',
        ' Follow-up ',
      );
      expect(reopen).toHaveBeenCalledTimes(canReopen ? 1 : 0);
      expect(model.replyDiscussionError).toBe('');
      expect(model.resolveDiscussionError).toBe(
        canReopen ? 'Could not reopen' : '',
      );
    },
  );
});
