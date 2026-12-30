import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type {
  GitLabMergeRequestDC,
  GitLabProjectDC,
} from '../../data-contracts';
import { getMergeRequestChanges } from './get-merge-request-changes';

const connection: GitLabConnection = {
  id: 'gitlab',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'fake+token',
};
const project = {
  id: 42,
  path_with_namespace: 'group/project',
} as GitLabProjectDC;
const firstDiff = {
  old_path: 'first.ts',
  new_path: 'first.ts',
  diff: '+first',
  new_file: false,
  renamed_file: false,
  deleted_file: false,
};
const secondDiff = {
  ...firstDiff,
  old_path: 'second.ts',
  new_path: 'second.ts',
  diff: '+second',
};

describe('getMergeRequestChanges', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const requestUrl = (index: number) =>
    new URL(String(fetchMock.mock.calls[index][0]), connection.gitlabUrl);

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([502, 503, 504])(
    'keeps HTTP %i retryable after exhausting all diff endpoints',
    async (status) => {
      fetchMock.mockImplementation(async () => new Response(null, { status }));
      const detail = {
        state: 'opened',
        target_branch: 'main',
        diff_refs: { start_sha: 'base', head_sha: 'head' },
      } as GitLabMergeRequestDC;
      await expect(
        getMergeRequestChanges(
          connection,
          project,
          13,
          null,
          null,
          undefined,
          detail,
        ),
      ).rejects.toMatchObject({ status });
    },
  );

  it('preserves the network failure if the fallback compare returns no diff field', async () => {
    const error = new TypeError('Failed to fetch');
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(Response.json({}));
    const detail = {
      diff_refs: { start_sha: 'base', head_sha: 'head' },
    } as GitLabMergeRequestDC;
    await expect(
      getMergeRequestChanges(
        connection,
        project,
        13,
        null,
        null,
        undefined,
        detail,
      ),
    ).rejects.toBe(error);
  });

  it('does not replace an interrupted page with an empty fallback result', async () => {
    fetchMock
      .mockResolvedValueOnce(
        Response.json({
          diff_files: [firstDiff],
          pagination: { total_pages: 2 },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 502 }))
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(Response.json({ diffs: [] }));
    const progress = vi.fn();
    const detail = {
      diff_refs: { start_sha: 'base', head_sha: 'head' },
    } as GitLabMergeRequestDC;
    await expect(
      getMergeRequestChanges(
        connection,
        project,
        13,
        null,
        null,
        undefined,
        detail,
        progress,
      ),
    ).rejects.toMatchObject({ status: 502 });
    expect(progress).toHaveBeenCalledOnce();
    expect(progress).toHaveBeenCalledWith([expect.objectContaining(firstDiff)]);
  });

  it('accepts a complete REST fallback after a web outage, but not a shorter one for the same head', async () => {
    const load = () =>
      getMergeRequestChanges(
        connection,
        project,
        13,
        null,
        null,
        undefined,
        {} as GitLabMergeRequestDC,
        undefined,
        2,
      );
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json([firstDiff]))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json([firstDiff, secondDiff]));
    await expect(load()).rejects.toMatchObject({ status: 503 });
    await expect(load()).resolves.toEqual([firstDiff, secondDiff]);
  });

  it.each([401, 403])(
    'surfaces a REST permission error %i even after a web outage',
    async (status) => {
      fetchMock
        .mockResolvedValueOnce(new Response(null, { status: 502 }))
        .mockResolvedValueOnce(new Response(null, { status }));
      await expect(
        getMergeRequestChanges(connection, project, 13, 8),
      ).rejects.toMatchObject({ status });
    },
  );

  it('requests the latest web diffs without HTTP cache and reads all JSON pages', async () => {
    fetchMock
      .mockResolvedValueOnce(
        Response.json({
          diff_files: [firstDiff],
          pagination: { total_pages: 2 },
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          diff_files: [secondDiff],
          pagination: { total_pages: 2 },
        }),
      );

    const changes = await getMergeRequestChanges(connection, project, 13);

    expect(changes).toEqual([
      expect.objectContaining(firstDiff),
      expect.objectContaining(secondDiff),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (let index = 0; index < 2; index++) {
      const url = requestUrl(index);
      expect(url.pathname).toMatch(
        /group\/project\/-\/merge_requests\/13\/diffs_batch\.json$/,
      );
      expect(url.searchParams.get('diff_head')).toBe('true');
      expect(url.searchParams.has('private_token')).toBe(false);
      expect(
        new Headers(fetchMock.mock.calls[index][1]?.headers).get(
          'PRIVATE-TOKEN',
        ),
      ).toBe(connection.gitToken);
      expect(url.searchParams.get('page')).toBe(String(index + 1));
      expect(fetchMock.mock.calls[index][1]?.cache).toBe('no-store');
    }
  });

  it.each(['web', 'rest'])(
    'publishes the first %s page before the second responds',
    async (source) => {
      const pending = Promise.withResolvers<Response>();
      if (source === 'rest') {
        fetchMock
          .mockResolvedValueOnce(new Response(null, { status: 404 }))
          .mockResolvedValueOnce(
            Response.json([firstDiff], { headers: { 'x-next-page': '2' } }),
          );
      } else {
        fetchMock.mockResolvedValueOnce(
          Response.json({
            diff_files: [firstDiff],
            pagination: { total_pages: 2 },
          }),
        );
      }
      fetchMock.mockReturnValueOnce(pending.promise);
      const onProgress = vi.fn();
      const result = getMergeRequestChanges(
        connection,
        project,
        13,
        null,
        null,
        undefined,
        undefined,
        onProgress,
      );
      await vi.waitFor(() => expect(onProgress).toHaveBeenCalledOnce());
      const firstPage = onProgress.mock.calls[0][0];
      expect(firstPage).toEqual([expect.objectContaining(firstDiff)]);
      pending.resolve(
        Response.json(
          source === 'rest' ? [secondDiff] : { diff_files: [secondDiff] },
        ),
      );
      await expect(result).resolves.toEqual([
        expect.objectContaining(firstDiff),
        expect.objectContaining(secondDiff),
      ]);
      expect(firstPage).toHaveLength(1);
    },
  );

  it('does not start fallback requests after cancelling a paged diff', async () => {
    const controller = new AbortController();
    const pending = Promise.withResolvers<Response>();
    fetchMock
      .mockResolvedValueOnce(
        Response.json({
          diff_files: [firstDiff],
          pagination: { total_pages: 2 },
        }),
      )
      .mockReturnValueOnce(pending.promise);
    const result = getMergeRequestChanges(
      connection,
      project,
      13,
      null,
      null,
      controller.signal,
    );
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    controller.abort();
    pending.reject(controller.signal.reason);
    await expect(result).rejects.toBe(controller.signal.reason);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("reads the historical REST version's diffs when the web endpoint is unavailable", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ id: 8, diffs: [firstDiff] }));

    await expect(
      getMergeRequestChanges(connection, project, 13, 8),
    ).resolves.toEqual([firstDiff]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(requestUrl(0).searchParams.get('diff_id')).toBe('8');
    expect(requestUrl(0).searchParams.has('private_token')).toBe(false);
    expect(
      new Headers(fetchMock.mock.calls[0][1]?.headers).get('PRIVATE-TOKEN'),
    ).toBe(connection.gitToken);
    expect(requestUrl(1).pathname).toMatch(
      /\/api\/v4\/projects\/42\/merge_requests\/13\/versions\/8$/,
    );
    expect(requestUrl(1).searchParams.toString()).toBe('unidiff=true');
  });

  it('does not fetch the latest diff if a historical version cannot be loaded', async () => {
    fetchMock.mockImplementation(
      async () => new Response(null, { status: 404 }),
    );

    await expect(
      getMergeRequestChanges(connection, project, 13, 8),
    ).rejects.toThrow('Could not load merge request changes');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("uses the supplied detail's head for compare without re-fetching it", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ diffs: [secondDiff] }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));
    const detail = {
      state: 'opened',
      target_branch: 'main',
      diff_refs: { start_sha: 'base', head_sha: 'new-head' },
    } as GitLabMergeRequestDC;

    await expect(
      getMergeRequestChanges(
        connection,
        project,
        13,
        null,
        null,
        undefined,
        detail,
      ),
    ).resolves.toEqual([secondDiff]);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(requestUrl(1).pathname).toMatch(/\/merge_requests\/13\/diffs$/);
    expect(fetchMock.mock.calls[1][1]?.cache).toBe('no-store');
    expect(requestUrl(2).pathname).toMatch(/\/repository\/compare$/);
    expect(requestUrl(2).searchParams.get('from')).toBe('main');
    expect(requestUrl(2).searchParams.get('to')).toBe('new-head');
    expect(fetchMock.mock.calls[2][1]?.cache).toBe('no-store');
  });
});
