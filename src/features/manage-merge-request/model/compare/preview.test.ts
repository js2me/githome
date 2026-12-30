import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab/data-contracts';
import {
  type Comparison,
  getRepositoryComparison,
} from '@/shared/api/gitlab/endpoints/repository/compare/get-comparison';
import {
  previewPath,
  previewRefs,
  schedulePreview,
  summarizeComparison,
} from './preview';

const connection = {
  id: 'demo',
  gitlabUrl: 'https://gitlab.test',
  gitToken: 'fake',
};
const feature = { from: 'main', to: 'feature/a', straight: false };
const signal = new AbortController().signal;
const change: GitLabMergeRequestChangeDC = {
  old_path: 'a.ts',
  new_path: 'b.ts',
  new_file: false,
  deleted_file: false,
  renamed_file: true,
  diff: '@@ -1,2 +1,3 @@\n-old\n+new\n+another\n same\n',
};
const commit = {
  id: 'abc123',
  short_id: 'abc123',
  title: 'A',
  message: 'A',
  author_name: 'Ada',
  committed_date: '2026-11-01',
  created_at: '2026-11-01',
};

function mockFetch() {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('New MR comparison', () => {
  it('compares the source head against the target merge base and rejects incomplete or identical refs', () => {
    expect(previewRefs(7, 7, ' feature/a ', ' main ')).toEqual(feature);
    for (const [source, target] of [
      ['main', 'main '],
      ['main', '  '],
      ['', 'main'],
    ]) {
      expect(previewRefs(7, 7, source, target)).toBeUndefined();
    }
  });
  it('uses the source endpoint for forks, including branches with the same name', async () => {
    const fetch = mockFetch().mockResolvedValue(
      Response.json({ commits: [], diffs: [] }),
    );
    const refs = previewRefs(7, 42, 'fix/a+#', 'fix/a+#');
    expect(refs).toEqual({
      from: 'fix/a+#',
      to: 'fix/a+#',
      straight: false,
      from_project_id: 42,
    });
    await getRepositoryComparison(connection, 7, refs!, signal);
    const [url, options] = fetch.mock.calls[0];
    expect(String(url)).toContain('/projects/7/repository/compare?');
    expect(
      Object.fromEntries(
        new URL(String(url), connection.gitlabUrl).searchParams,
      ),
    ).toEqual({
      from: 'fix/a+#',
      to: 'fix/a+#',
      straight: 'false',
      from_project_id: '42',
    });
    expect(options).toMatchObject({ signal, cache: 'no-store' });
    expect(options?.method ?? 'GET').toBe('GET');
  });
  it('retains the commit list, exact rename and known line totals for incomplete diffs', () => {
    const file = { ...change, old_path: ' old.ts', new_path: 'file.ts ' };
    const hidden = { ...change, diff: '', collapsed: true };
    expect(previewPath(file)).toBe('" old.ts" → "file.ts "');
    expect(
      previewPath({ ...change, renamed_file: false, deleted_file: true }),
    ).toBe('a.ts');
    const result = summarizeComparison({
      commits: [commit],
      diffs: [file, hidden],
    });
    expect(result).toEqual({
      commits: [commit],
      files: [file, hidden],
      partial: true,
      fileCount: 2,
      commitCount: 1,
      additions: 2,
      deletions: 1,
    });
    expect(
      summarizeComparison({
        commits: [],
        diffs: [{ ...hidden, collapsed: false, too_large: true }],
      }).partial,
    ).toBe(true);
  });
  it('does not misrepresent a timeout or malformed arrays as an empty comparison', () => {
    expect(
      summarizeComparison({ commits: [], diffs: [], compare_same_ref: true })
        .partial,
    ).toBe(false);
    expect(
      summarizeComparison({
        commits: [commit],
        diffs: [],
        compare_timeout: true,
      }),
    ).toMatchObject({ partial: true, fileCount: '—', commitCount: 1 });
    expect(
      summarizeComparison({
        commits: [commit],
        diffs: [change],
        compare_timeout: true,
      }),
    ).toMatchObject({ partial: true, fileCount: '1+', commitCount: 1 });
    expect(
      summarizeComparison({ commits: [commit] } as Comparison),
    ).toMatchObject({ commits: [commit], partial: true });
    expect(() => summarizeComparison({} as Comparison)).toThrow();
  });
  it('coalesces edits and ignores responses that arrive after a branch change or closing', async () => {
    vi.useFakeTimers();
    const delayed = Promise.withResolvers<Response>();
    const fetch = mockFetch()
      .mockReturnValueOnce(delayed.promise)
      .mockResolvedValueOnce(Response.json({ commits: [commit], diffs: [] }));
    const publish = vi.fn();
    const initial = schedulePreview(connection, 7, feature, signal, publish);
    initial();
    await vi.runAllTimersAsync();
    expect(fetch).not.toHaveBeenCalled();
    const previous = schedulePreview(connection, 7, feature, signal, publish);
    await vi.runAllTimersAsync();
    expect(fetch).toHaveBeenCalledTimes(1);
    previous();
    expect(fetch.mock.calls[0][1]?.signal?.aborted).toBe(true);
    schedulePreview(
      connection,
      7,
      { ...feature, to: 'fresh' },
      signal,
      publish,
    );
    await vi.runAllTimersAsync();
    delayed.resolve(Response.json({ commits: [], diffs: [change] }));
    await vi.runAllTimersAsync();
    expect(publish).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ commits: [commit], files: [] }),
    );
    const lifetime = new AbortController();
    schedulePreview(connection, 7, feature, lifetime.signal, publish);
    lifetime.abort();
    await vi.runAllTimersAsync();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it.each([
    [404, 'notFound'],
    [403, 'error'],
    [500, 'error'],
  ])('reports HTTP %i as a recoverable preview error', async (status, text) => {
    vi.useFakeTimers();
    mockFetch().mockResolvedValue(new Response(null, { status }));
    const publish = vi.fn();
    schedulePreview(connection, 7, feature, signal, publish);
    await vi.runAllTimersAsync();
    expect(publish).toHaveBeenCalledExactlyOnceWith(text);
  });
});
