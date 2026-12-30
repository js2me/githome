import { afterEach, expect, it, vi } from 'vitest';
import { expandVariables, fillBranches, hasVariables } from './variables';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.example.com',
  gitToken: 'fixture',
};
const refs = {
  projectId: 4,
  targetId: 9,
  source: '47-improve',
  target: 'main',
  title: 'Test',
};
afterEach(() => vi.unstubAllGlobals());

it('does not request comparisons for branch placeholders or reinterpret inserted values', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  expect(fillBranches('%{source_branch} → %{target_branch}', '$&', '')).toBe(
    '$& → %{target_branch}',
  );
  expect(hasVariables('Plain text')).toBe(false);
  expect(
    await expandVariables(
      '%{source_branch} %{other}',
      connection,
      refs,
      new AbortController().signal,
    ),
  ).toBe('47-improve %{other}');
  expect(fetch).not.toHaveBeenCalled();
});

it('compares on the source, checks inferred issues in the target and respects auto-closing settings', async () => {
  const first = {
    title: 'One',
    message: 'One\n\nDetails %{source_branch}',
    author_name: 'Alice',
    author_email: 'a@test',
  };
  const second = { ...first, title: 'Two', message: 'Two' };
  const merge = {
    ...first,
    author_name: 'Author',
    author_email: 'my-commits@test',
    title: 'Merge',
    message: 'Merge',
    parent_ids: ['abc', 'def'],
  };
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(
      Response.json({ commits: [first, second, merge], compare_timeout: true }),
    )
    .mockResolvedValueOnce(Response.json({ iid: 47, project_id: 9 }))
    .mockResolvedValueOnce(
      Response.json({ email: 'private@test', commit_email: 'my-commits@test' }),
    );
  vi.stubGlobal('fetch', fetch);
  const text = await expandVariables(
    '%{first_commit}\n%{first_multiline_commit_description}\n%{all_commits}\n%{co_authored_by}\n%{closes_issue}',
    connection,
    { ...refs, autoClose: false },
    new AbortController().signal,
  );
  expect(text).toBe(
    'One\n\nDetails %{source_branch}\nDetails %{source_branch}\n* Two\n\n* One\n\nDetails %{source_branch}\nCo-authored-by: Alice <a@test>\nRelated to #47',
  );
  expect(String(fetch.mock.calls[0][0])).toContain(
    '/projects/4/repository/compare?from=main&to=47-improve&straight=false&from_project_id=9',
  );
  expect(String(fetch.mock.calls[1][0])).toMatch(/\/projects\/9\/issues\/47$/);
  expect(String(fetch.mock.calls[2][0])).toMatch(/\/user$/);
});

it('omits absent issues and refuses incomplete comparison data', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json({}, { status: 404 }))
    .mockResolvedValueOnce(Response.json({ commits: [{ id: 'no-message' }] }));
  vi.stubGlobal('fetch', fetch);
  const signal = new AbortController().signal;
  expect(
    await expandVariables(
      'Start\n\n%{closes_issue}\n\nReady',
      connection,
      refs,
      signal,
    ),
  ).toBe('Start\n\nReady');
  await expect(
    expandVariables('%{all_commits}', connection, refs, signal),
  ).rejects.toThrow();
});
