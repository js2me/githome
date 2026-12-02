import { describe, expect, it, vi } from 'vitest';
import { CloudRequestError } from '@/shared/api/forge/cloud-client';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import {
  collectReviewDiff,
  hasCompleteReviewDiff,
  MAX_REVIEW_DIFF_PAGES,
  probeReviewHeadFile,
  readCoherentReview,
} from './review-snapshot';

const change: ReviewFileChange = {
  old_path: 'src/example.ts',
  new_path: 'src/example.ts',
  diff: '@@ -1 +1 @@\n-old\n+new',
  new_file: false,
  renamed_file: false,
  deleted_file: false,
};

const signal = new AbortController().signal;

describe('latest AI review snapshot', () => {
  it('checks a mutable diff against the same revision and retries after a push', async () => {
    const heads = vi
      .fn()
      .mockResolvedValueOnce({ head: 'old' })
      .mockResolvedValueOnce({ head: 'new' })
      .mockResolvedValueOnce({ head: 'new' });
    const diffs = vi.fn(async ({ head }: { head: string }) => [head]);
    await expect(
      readCoherentReview(heads, diffs, ({ head }) => head, signal),
    ).resolves.toEqual({ head: { head: 'new' }, diff: ['new'] });
    expect(diffs.mock.calls).toEqual([[{ head: 'old' }], [{ head: 'new' }]]);
  });

  it('does not combine the last patch with a revision that moved repeatedly', async () => {
    const heads = vi
      .fn()
      .mockResolvedValueOnce('A')
      .mockResolvedValueOnce('B')
      .mockResolvedValueOnce('C');
    await expect(
      readCoherentReview(heads, async (head) => [head], String, signal),
    ).rejects.toThrow();
  });

  it('does not treat repeating or unbounded pagination as complete', async () => {
    const repeat = vi.fn(async () => ({
      items: [change],
      nextCursor: 'repeat',
    }));
    expect(await collectReviewDiff(repeat, signal)).toMatchObject({
      reachedEnd: false,
    });
    expect(repeat).toHaveBeenCalledTimes(2);

    let page = 0;
    const many = vi.fn(async () => ({
      items: [change],
      nextCursor: String(++page),
    }));
    expect(await collectReviewDiff(many, signal)).toMatchObject({
      reachedEnd: false,
    });
    expect(many).toHaveBeenCalledTimes(MAX_REVIEW_DIFF_PAGES);
  });

  it('requires the expected count, a unique file per patch, and no omitted patch text', () => {
    expect(hasCompleteReviewDiff([change], 1, true)).toBe(true);
    expect(hasCompleteReviewDiff([change], 2, true)).toBe(false);
    expect(hasCompleteReviewDiff([change], undefined, true)).toBe(false);
    expect(hasCompleteReviewDiff([change, change], 2, true)).toBe(false);
    expect(
      hasCompleteReviewDiff([{ ...change, added_lines: 2 }], 1, true),
    ).toBe(false);
    expect(
      hasCompleteReviewDiff([{ ...change, collapsed: true }], 1, true),
    ).toBe(false);
  });

  it('reports a missing file only after a 404 and successful exact-head confirmation', async () => {
    const missing = vi.fn().mockRejectedValue(new CloudRequestError(404));
    await expect(
      probeReviewHeadFile(missing, async () => true, signal),
    ).resolves.toEqual({ status: 'missing' });
    await expect(
      probeReviewHeadFile(missing, async () => false, signal),
    ).resolves.toEqual({ status: 'unknown' });
    const denied = vi.fn().mockRejectedValue(new CloudRequestError(403));
    const confirm = vi.fn().mockResolvedValue(true);
    await expect(probeReviewHeadFile(denied, confirm, signal)).resolves.toEqual(
      { status: 'unknown' },
    );
    expect(confirm).not.toHaveBeenCalled();
  });

  it('does not use lossy or binary content to infer that a snippet is absent', async () => {
    await expect(
      probeReviewHeadFile(
        async () => '',
        async () => false,
        signal,
      ),
    ).resolves.toEqual({ status: 'found', text: '' });
    await expect(
      probeReviewHeadFile(
        async () => '\uFFFD',
        async () => false,
        signal,
      ),
    ).resolves.toEqual({ status: 'unknown' });
    await expect(
      probeReviewHeadFile(
        async () => '\0byte',
        async () => false,
        signal,
      ),
    ).resolves.toEqual({ status: 'unknown' });
  });

  it('propagates a cancelled file probe', async () => {
    const controller = new AbortController();
    const result = probeReviewHeadFile(
      async () => {
        controller.abort();
        return 'unread';
      },
      async () => false,
      controller.signal,
    );
    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
  });
});
