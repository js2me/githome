import { expect, it } from 'vitest';
import { agentContext, type CopyRow, canPull, processCopies } from './overview';

const entry = {
  id: 'a',
  connectionId: 'account',
  projectId: 1,
  path: '/work/a',
};
const row: CopyRow = {
  entry,
  fetched: 'now',
  snapshot: {
    checkout: {
      entry,
      head: 'a',
      branch: 'main',
      tracking: { remote: 'origin', branch: 'main' },
      remotes: [
        {
          name: 'origin',
          transport: 'web' as const,
          host: 'git.example.org',
          path: 'team/demo',
        },
      ],
    },
    dirty: false,
    branches: [],
    latest: 'test',
    upstream: { ahead: 0, behind: 1, sha: 'b', incoming: [] },
  },
};

it('offers fast-forward only after successful fetch with no local changes or divergence', () => {
  expect(canPull(row)).toBe(true);
  expect(canPull({ ...row, fetched: undefined })).toBe(false);
  expect(canPull({ ...row, error: 'failed' })).toBe(false);
  expect(canPull({ ...row, snapshot: { ...row.snapshot!, dirty: true } })).toBe(
    false,
  );
  expect(
    canPull({
      ...row,
      snapshot: {
        ...row.snapshot!,
        upstream: { ...row.snapshot!.upstream!, ahead: 1 },
      },
    }),
  ).toBe(false);
});

it('includes branch and checked revisions without untrusted commit subjects', () => {
  const context = agentContext([row]);
  expect(context).toContain('AGENTS.md');
  expect(JSON.parse(context.split('\n')[1])).toMatchObject({
    directory: entry.path,
    branch: 'main',
    head: 'a',
    upstream: 'b',
    behind: 1,
  });
  expect(context).not.toContain('test');
});

it('limits simultaneous checks across many repositories', async () => {
  let active = 0,
    peak = 0,
    done = 0;
  await processCopies(
    Array.from({ length: 25 }),
    async () => {
      active++;
      peak = Math.max(peak, active);
      await Promise.resolve();
      done++;
      active--;
    },
    new AbortController().signal,
  );
  expect([done, peak]).toEqual([25, 3]);
});
