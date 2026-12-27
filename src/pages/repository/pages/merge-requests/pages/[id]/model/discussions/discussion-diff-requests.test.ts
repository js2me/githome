import { environmentManager, isServer } from '@tanstack/query-core';
import { observable, runInAction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MergeRequestGitDiff } from '@/features/merge-requests/model/mr-git-diff';
import {
  type GitLabMergeRequestDC,
  type GitLabMergeRequestVersionDC,
  type GitLabNotePositionDC,
  type GitLabProjectDC,
  gitlabApi,
} from '@/shared/api/gitlab';
import type { Globals } from '@/shared/model/globals';
import { MergeRequestDiscussionDiffs } from './discussion-diffs';

const globals = {
  stores: {
    settings: {
      activeConnection: {
        id: 'diff-tests',
        gitlabUrl: 'https://gitlab.example',
        gitToken: 'test',
      },
    },
  },
} as Globals;
const project = {
  id: 1,
  path_with_namespace: 'group/project',
} as GitLabProjectDC;
const latest: GitLabMergeRequestDC = {
  id: 1,
  iid: 1,
  title: 'Latest changes',
  web_url: 'https://gitlab.example/group/project/-/merge_requests/1',
  state: 'opened',
  source_branch: 'feature',
  target_branch: 'main',
  updated_at: '2026-01-02',
  diff_refs: { base_sha: 'base', start_sha: 'start', head_sha: 'latest' },
};
const historical: GitLabMergeRequestVersionDC = {
  id: 3,
  base_commit_sha: 'base',
  start_commit_sha: 'start',
  head_commit_sha: 'original',
  created_at: '2026-01-01',
};
const historicPosition: GitLabNotePositionDC = {
  base_sha: historical.base_commit_sha,
  start_sha: historical.start_commit_sha,
  head_sha: historical.head_commit_sha,
  old_path: 'src/review.ts',
  new_path: 'src/review.ts',
  new_line: 2,
};
const patch = {
  old_path: 'src/review.ts',
  new_path: 'src/review.ts',
  diff: '@@ -1,1 +1,2 @@\n before\n+original code',
  new_file: false,
  renamed_file: false,
  deleted_file: false,
};

describe('discussion context requests', () => {
  let controller: AbortController;

  beforeEach(() => {
    vi.useFakeTimers();
    environmentManager.setIsServer(() => false);
    controller = new AbortController();
    vi.spyOn(gitlabApi, 'getMergeRequestVersions').mockResolvedValue([
      historical,
    ]);
  });

  afterEach(() => {
    controller.abort();
    queryClient.clear();
    environmentManager.setIsServer(() => isServer);
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const setup = async () => {
    const positions = observable.box<readonly GitLabNotePositionDC[]>([], {
      deep: false,
    });
    const options = {
      globals,
      abortSignal: controller.signal,
      params: () => ({ project, mergeRequestIid: 1 }),
      getMergeRequestDetail: () => latest,
    };
    const gitDiff = new MergeRequestGitDiff(options);
    const discussion = new MergeRequestDiscussionDiffs({
      ...options,
      gitDiff,
      getPositions: () => positions.get(),
    });
    await vi.advanceTimersByTimeAsync(0);
    return {
      discussion,
      show: async (next: readonly GitLabNotePositionDC[]) => {
        runInAction(() => positions.set(next));
        await vi.advanceTimersByTimeAsync(0);
      },
    };
  };

  it('fetches one historical patch for multiple threads and reuses its cache', async () => {
    const diffs = vi
      .spyOn(gitlabApi, 'getMergeRequestChanges')
      .mockImplementation(async (_connection, _project, _iid, version) =>
        version === historical.id ? [patch] : [],
      );
    const raw = vi.spyOn(gitlabApi, 'getRepositoryFileContent');
    const { discussion, show } = await setup();
    expect(diffs.mock.calls.map((args) => args[3])).toEqual([null]);

    await show([historicPosition, { ...historicPosition }]);
    expect(discussion.forPosition(historicPosition)).toMatchObject({
      outdated: true,
      versionId: historical.id,
      loading: false,
      lines: [expect.anything(), { selected: true, text: 'original code' }],
    });
    await show([]);
    await show([historicPosition]);
    expect(diffs.mock.calls.map((args) => args[3])).toEqual([
      null,
      historical.id,
    ]);
    expect(raw).not.toHaveBeenCalled();
  });

  it('cancels the historical request when leaving Discussion', async () => {
    let requestSignal: AbortSignal | undefined;
    vi.spyOn(gitlabApi, 'getMergeRequestChanges').mockImplementation(
      async (_connection, _project, _iid, version, _refs, signal) => {
        if (!version || !signal) return [];
        requestSignal = signal;
        return new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), {
            once: true,
          });
        });
      },
    );
    const raw = vi.spyOn(gitlabApi, 'getRepositoryFileContent');
    const { discussion, show } = await setup();
    await show([historicPosition]);
    expect(requestSignal?.aborted).toBe(false);
    expect(discussion.forPosition(historicPosition).loading).toBe(true);
    await show([]);
    expect(requestSignal?.aborted).toBe(true);
    expect(raw).not.toHaveBeenCalled();
  });

  it('degrades to an unavailable preview if the archived file is also missing', async () => {
    vi.spyOn(gitlabApi, 'getMergeRequestChanges').mockResolvedValue([]);
    const raw = vi
      .spyOn(gitlabApi, 'getRepositoryFileContent')
      .mockRejectedValue(new Error('File not found'));
    const { discussion, show } = await setup();
    await show([historicPosition, { ...historicPosition }]);
    expect(discussion.forPosition(historicPosition)).toMatchObject({
      outdated: true,
      versionId: historical.id,
      loading: false,
      lines: [],
    });
    expect(raw).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      project.id,
      historicPosition.new_path,
      historicPosition.head_sha,
      expect.any(AbortSignal),
    );
  });
});
