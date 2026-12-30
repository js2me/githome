import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { participants, relatedIssues } from './read';

const target = {
  connection: {
    id: 'one',
    gitlabUrl: 'https://gitlab.example.test',
    gitToken: 'fixture',
  },
  projectId: 77,
  iid: 5,
};
const issue = {
  id: 10,
  iid: 4,
  project_id: 77,
  title: 'Lock sessions',
  state: 'opened',
};
const signal = new AbortController().signal;
const fetcher = vi.fn<typeof fetch>();
beforeEach(() => {
  fetcher.mockReset();
  vi.stubGlobal('fetch', fetcher);
});
afterEach(() => vi.unstubAllGlobals());

it('merges all pages, keeps closing issues first and distinguishes other projects and external trackers', async () => {
  fetcher
    .mockResolvedValueOnce(
      Response.json([issue], { headers: { 'X-Next-Page': '2' } }),
    )
    .mockResolvedValueOnce(
      Response.json([
        issue,
        {
          ...issue,
          project_id: 78,
          id: 11,
          references: { full: 'group/tools#4' },
          confidential: true,
        },
      ]),
    )
    .mockResolvedValueOnce(
      Response.json([{ id: 'TOOLS-5', title: 'Keep history' }]),
    );
  const data = await relatedIssues(target, signal);
  expect(data.items).toMatchObject([
    { closing: true, issue: { kind: 'gitlab', id: 10 } },
    { closing: true, issue: { kind: 'external', id: 'TOOLS-5' } },
    {
      closing: false,
      issue: {
        kind: 'gitlab',
        id: 11,
        projectId: 78,
        fullReference: 'group/tools#4',
        confidential: true,
      },
    },
  ]);
  expect(data.missing).toBeUndefined();
  expect(
    fetcher.mock.calls.every(([, init]) => init?.cache === 'no-store'),
  ).toBe(true);
  expect(String(fetcher.mock.calls[2][0])).toContain('closes_issues?');
  expect(String(fetcher.mock.calls[2][0])).toContain('page=2');
});

it('keeps permitted results when one endpoint is rate-limited or malformed and does not fake an empty list', async () => {
  fetcher
    .mockResolvedValueOnce(Response.json({}, { status: 429 }))
    .mockResolvedValueOnce(Response.json([issue]))
    .mockResolvedValueOnce(Response.json([issue]))
    .mockResolvedValueOnce(Response.json([{ ...issue, iid: 'invalid' }]))
    .mockResolvedValueOnce(Response.json({}, { status: 403 }))
    .mockResolvedValueOnce(Response.json({}, { status: 404 }));
  expect(await relatedIssues(target, signal)).toMatchObject({
    missing: 'closing',
    items: [{ closing: false }],
  });
  expect(await relatedIssues(target, signal)).toMatchObject({
    missing: 'related',
    items: [{ closing: true }],
  });
  await expect(relatedIssues(target, signal)).rejects.toMatchObject({
    status: 403,
  });
});

it('does not retain arbitrary user details or accept invalid participants', async () => {
  const user = { id: 2, username: 'dev', name: 'Dev' };
  fetcher
    .mockResolvedValueOnce(Response.json([{ ...user, email: 'ignored' }]))
    .mockResolvedValueOnce(Response.json([{ ...user, name: null }]));
  expect(await participants(target, signal)).toEqual([user]);
  await expect(participants(target, signal)).rejects.toThrow();
  await expect(participants({ ...target, iid: -1 }, signal)).rejects.toThrow();
  expect(fetcher).toHaveBeenCalledTimes(2);
});
