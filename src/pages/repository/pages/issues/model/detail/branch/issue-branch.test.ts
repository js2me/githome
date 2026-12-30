import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GitLabIssue } from '@/shared/api/gitlab/endpoints/issues/contracts';
import { availableBranch, issueBranchName } from './name';
import {
  checkIssue,
  resolveIssueSource,
  sourceOptions,
  validSource,
} from './source';

const target = {
  connection: {
    id: 'test',
    gitlabUrl: 'https://gitlab.example',
    gitToken: 'mock',
  },
  projectId: 77,
};
const issue = {
  id: 92,
  iid: 5,
  project_id: 77,
  title: 'Résumé – Fix work_spaces!',
  confidential: false,
  state: 'opened',
} as GitLabIssue;
const signal = new AbortController().signal;
const sha = 'a'.repeat(40);
const mock = () => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
afterEach(() => vi.unstubAllGlobals());

describe('Issue branch suggestions', () => {
  it('honours the project template and parameterizes username separately', () => {
    expect(issueBranchName(issue)).toBe('5-resume-fix-work_spaces');
    expect(
      issueBranchName(issue, '%{branch_creator}/%{id}-%{title}', 'Riley.L'),
    ).toBe('Riley-L/5-resume-fix-work_spaces');
    expect(issueBranchName({ ...issue, title: '🎉' })).toBe('5');
    expect(issueBranchName(issue, '%{id}/../bad')).toBe('5');
  });
  it('never includes a confidential issue title or its project template in the name', () => {
    expect(
      issueBranchName(
        { ...issue, confidential: true },
        'x-%{title}/%{branch_creator}',
        'Riley',
      ),
    ).toBe('5-confidential-issue');
  });
  it('truncates on a word boundary and appends the first free suffix', () => {
    expect(
      issueBranchName({ ...issue, title: `short ${'a'.repeat(110)}` }),
    ).toBe('5-short');
    expect(
      availableBranch('5-fix', [
        { name: '5-fix' },
        { name: '5-fix-2' },
        { name: '5-fix-4' },
      ]),
    ).toBe('5-fix-3');
  });
});

describe('Issue branch source', () => {
  it('resolves branch and tag by their exact kind, with encoded paths', async () => {
    const ref = 'stable/v1+fix';
    const fetch = mock()
      .mockResolvedValueOnce(Response.json({ name: ref, commit: { id: sha } }))
      .mockResolvedValueOnce(
        Response.json({ name: ref, commit: { id: 'b'.repeat(40) } }),
      );
    expect(await resolveIssueSource(target, 'branches', ref, signal)).toBe(sha);
    expect(await resolveIssueSource(target, 'tags', ref, signal)).toBe(
      'b'.repeat(40),
    );
    expect(fetch.mock.calls[0][0]).toContain('/branches/stable%2Fv1%2Bfix');
    expect(fetch.mock.calls[1][0]).toContain('/tags/stable%2Fv1%2Bfix');
    expect(
      fetch.mock.calls.every(([, options]) => options?.cache === 'no-store'),
    ).toBe(true);
  });
  it('does not downgrade invalid refs or interpret a short hash as a full commit', async () => {
    const fetch = mock();
    expect(validSource('tags', '..')).toBe(false);
    expect(validSource('branches', 'bad*')).toBe(false);
    expect(
      await resolveIssueSource(target, 'sha', sha.toUpperCase(), signal),
    ).toBe(sha);
    await expect(
      resolveIssueSource(target, 'sha', 'abc123', signal),
    ).rejects.toThrow();
    expect(await sourceOptions(target, 'sha', '', signal)).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('creates a task suggestion from the same project template and validates the project task by IID', async () => {
    const task = { ...issue, issue_type: 'task' as const };
    mock().mockResolvedValueOnce(Response.json(task));
    await expect(checkIssue(target, task, signal)).resolves.toBeUndefined();
    expect(
      issueBranchName(task, '%{id}-%{branch_creator}/%{title}', 'Alex'),
    ).toBe('5-Alex/resume-fix-work_spaces');
  });
  it('rejects mismatched tag and branch results', async () => {
    mock()
      .mockResolvedValueOnce(
        Response.json({ name: 'main', commit: { id: sha } }),
      )
      .mockResolvedValueOnce(
        Response.json({ name: 'stable', commit: { id: 'short' } }),
      );
    await expect(
      resolveIssueSource(target, 'branches', 'stable', signal),
    ).rejects.toThrow();
    await expect(
      resolveIssueSource(target, 'tags', 'stable', signal),
    ).rejects.toThrow();
  });
  it.each([
    { confidential: true },
    { id: 5 },
    { state: 'closed' },
    { issue_type: 'task' },
    { title: 'Renamed' },
    { project_id: 1 },
  ])('rechecks issue visibility and identity %o', async (patch) => {
    const fetch = mock().mockResolvedValueOnce(
      Response.json({ ...issue, ...patch }),
    );
    await expect(checkIssue(target, issue, signal)).rejects.toThrow();
    expect(fetch.mock.calls[0][0]).toContain('/projects/77/issues/5');
    expect(fetch.mock.calls[0][1]?.cache).toBe('no-store');
  });
});
