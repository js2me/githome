import { afterEach, describe, expect, it, vi } from 'vitest';
import { commitInitial, firstBranch, readmeHeading } from './commit';

const project = {
  id: 7,
  name: 'Example [x] <img>',
  path_with_namespace: 'team/session',
  web_url: 'https://gitlab.example/team/session',
  default_branch: 'release/stable',
  empty_repo: true,
};
const target = {
  connection: {
    id: 'test',
    gitlabUrl: 'https://gitlab.example',
    gitToken: 'mock',
  },
  projectId: 7,
  signal: new AbortController().signal,
};
const actions = [
  { action: 'create' as const, file_path: 'README.md', content: '# Session\n' },
  {
    action: 'create' as const,
    file_path: 'example.bin',
    content: 'AA==',
    encoding: 'base64' as const,
  },
];
const sha = 'a'.repeat(40);
const commit = { id: sha, parent_ids: [] };
const submit = () => commitInitial(target, 'release/stable', 'Set up', actions);
const mock = () => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
afterEach(() => vi.unstubAllGlobals());

describe('First commit', () => {
  it('suggests the configured default and escapes the Markdown heading', () => {
    expect(firstBranch(project)).toBe(project.default_branch);
    expect(firstBranch({ ...project, default_branch: 'invalid branch' })).toBe(
      'main',
    );
    expect(readmeHeading(project)).toBe('# Example \\[x\\] \\<img\\>\n');
  });
  it('rechecks both project and branch list uncached, with no start branch, force or second write', async () => {
    const fetch = mock()
      .mockResolvedValueOnce(Response.json(project))
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(Response.json(commit, { status: 201 }));
    await expect(submit()).resolves.toEqual(commit);
    expect(fetch).toHaveBeenCalledTimes(3);
    const [repo, branches, write] = fetch.mock.calls;
    expect(repo[1]?.cache).toBe('no-store');
    expect(branches[1]?.cache).toBe('no-store');
    expect(branches[0]).toContain('/repository/branches?per_page=1');
    expect(write[0]).toContain('/repository/commits');
    expect(write[1]?.method).toBe('POST');
    expect(JSON.parse(String(write[1]?.body))).toEqual({
      branch: 'release/stable',
      commit_message: 'Set up',
      actions,
    });
  });
  it.each([
    { empty_repo: false },
    { archived: true },
    { marked_for_deletion_on: '2027-01-01' },
    { id: 17 },
    { permissions: { project_access: { access_level: 20 } } },
    { repository_access_level: 'disabled' },
  ])('rejects inaccessible or changed projects %o', async (patch) => {
    const fetch = mock().mockResolvedValueOnce(
      Response.json({ ...project, ...patch }),
    );
    await expect(submit()).rejects.toThrow();
    expect(fetch).toHaveBeenCalledOnce();
  });
  it('detects concurrent first pushes even when the project still reports empty', async () => {
    const fetch = mock()
      .mockResolvedValueOnce(Response.json(project))
      .mockResolvedValueOnce(Response.json([{ name: 'main' }]));
    await expect(submit()).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it.each([
    { id: 'short', parent_ids: [] },
    { id: sha, parent_ids: [sha] },
    { id: sha },
  ])('does not accept an unconfirmed root commit %o', async (result) => {
    const fetch = mock()
      .mockResolvedValueOnce(Response.json(project))
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(Response.json(result));
    await expect(submit()).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it('rejects invalid branch names and cancelled writes before reading', async () => {
    const fetch = mock();
    await expect(
      commitInitial(target, 'bad..name', 'Set up', actions),
    ).rejects.toThrow();
    await expect(
      commitInitial(
        { ...target, signal: AbortSignal.abort() },
        'stable',
        'Set up',
        actions,
      ),
    ).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
});
