import { describe, expect, it } from 'vitest';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type { AiLatestReview } from '@/shared/lib/ai/review-snapshot';
import type { AiReviewContext } from '@/shared/lib/ai/types';
import { getLineKeyFromDiffLine } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { snapshotAiThread } from '../model/context';
import type { AiThreadRecord } from '../model/history';
import { resolveLatestAiTarget } from './target';

const revision = 'a'.repeat(40);
const nextRevision = 'b'.repeat(40);
const path = 'src/transport.ts';
const text = 'const scoped = client.createScope();';
const key = getLineKeyFromDiffLine(path, path, {
  oldLine: null,
  newLine: 5,
  type: 'add',
  text,
});
const context: AiReviewContext = {
  workspace: {
    cacheScope: 'connection',
    revision,
    repositoryUrl: 'https://gitlab.test/project/transport.git',
  },
  title: 'Scope transport',
  reviewUrl: 'https://gitlab.test/project/transport/-/merge_requests/8',
};
const change: ReviewFileChange = {
  old_path: path,
  new_path: path,
  diff: `@@ -4,0 +5,1 @@\n+${text}`,
  new_file: false,
  renamed_file: false,
  deleted_file: false,
};
const origin = snapshotAiThread(context, change, {
  startKey: key ?? '',
  endKey: key ?? '',
  start: '+5',
  end: '+5',
  snippet: `+5 +${text}`,
});
const record: AiThreadRecord = {
  id: 'my-thread',
  original: origin,
  latest: origin,
  lastAttached: origin,
  history: { messages: [] },
  updatedAt: 0,
};
const latest: AiLatestReview = {
  context: {
    ...context,
    workspace: { ...context.workspace, revision: nextRevision },
  },
  changes: [],
  complete: true,
};

describe('AI review thread target', () => {
  it('finds exact moved text at its latest line and pins the request to the new SHA', async () => {
    const result = await resolveLatestAiTarget(record, {
      ...latest,
      changes: [{ ...change, diff: `@@ -8,0 +9,1 @@\n+${text}` }],
    });
    expect(result.status).toBe('moved');
    expect(result.snapshot).toMatchObject({
      revision: nextRevision,
      anchor: { start: '+9', end: '+9' },
    });
  });

  it('distinguishes content outside the diff from deleting its file', async () => {
    const fileWithText = await resolveLatestAiTarget(record, {
      ...latest,
      loadHeadFile: async () => ({ status: 'found', text }),
    });
    expect(fileWithText.status).toBe('outsideDiff');
    expect(fileWithText.snapshot.anchor).toBeUndefined();

    const deleted = await resolveLatestAiTarget(record, {
      ...latest,
      changes: [
        { ...change, deleted_file: true, diff: `@@ -5,1 +4,0 @@\n-${text}` },
      ],
    });
    expect(deleted.status).toBe('removed');
  });

  it('does not call a partial diff and a missing path proof of file deletion', async () => {
    const incomplete = await resolveLatestAiTarget(record, {
      ...latest,
      complete: false,
      loadHeadFile: async () => ({ status: 'missing' }),
    });
    expect(incomplete.status).toBe('unknown');
  });

  it('reports verified text in a current file even if the diff was incomplete', async () => {
    const result = await resolveLatestAiTarget(record, {
      ...latest,
      complete: false,
      loadHeadFile: async () => ({ status: 'found', text }),
    });
    expect(result.status).toBe('inFile');
  });

  it('describes changed text without swapping it for an unproven anchor', async () => {
    const result = await resolveLatestAiTarget(record, {
      ...latest,
      changes: [
        {
          ...change,
          diff: '@@ -4,0 +5,1 @@\n+const scoped = transport.fork();',
        },
      ],
      loadHeadFile: async () => ({
        status: 'found',
        text: 'const scoped = transport.fork();',
      }),
    });
    expect(result.status).toBe('changed');
    expect(result.snapshot.anchor).toBeUndefined();
    expect(result.snapshot.diff).toContain('transport.fork()');
  });
});
