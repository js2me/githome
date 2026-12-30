import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Rule } from '@/shared/api/gitlab/endpoints/protection/rules';
import type { RepositoryBranch } from '@/shared/lib/repository-files/contracts';
import { RemoteRepository } from '../repository';
import { removeMerged, reviewMerged } from './merged';
import { applyProtection, reviewProtection } from './protection';

const repo = new RemoteRepository(
  { id: 'a', gitlabUrl: 'https://gitlab.test', gitToken: 'fixture' },
  42,
  new AbortController().signal,
);
const ref = (name: string, changes: Partial<RepositoryBranch> = {}) => ({
  name,
  merged: true,
  protected: false,
  default: false,
  commit: {
    id: 'a'.repeat(40),
    title: 'msg',
    short_id: 'aaaaaaaa',
    author_name: 'Test',
    committed_date: '2026-05-01',
  },
  ...changes,
});
const rule = (name: string, id = 1): Rule => ({
  name,
  id,
  allow_force_push: false,
  push_access_levels: [{ access_level: 40 }],
  merge_access_levels: [{ access_level: 40 }],
});
function stub() {
  const project = {
    id: 42,
    path_with_namespace: 'team/app',
    default_branch: 'main',
    permissions: { project_access: { access_level: 40 } },
  };
  const state = {
    branches: [
      ref('main', { default: true, protected: true }),
      ref('a'),
      ref('feature/x'),
      ref('unmerged', { merged: false }),
      ref('protected', { protected: true }),
    ],
    rules: [] as Rule[],
    writes: [] as { url: string; body: unknown }[],
    project,
    mutate: false,
    fail: '',
    ignore: false,
    reads: 0,
  };
  const branch = (url: string, init: RequestInit) => {
    const name = decodeURIComponent(url.split('/branches/')[1]);
    const row = state.branches.find((item) => item.name === name);
    if (!row) return new Response(null, { status: 404 });
    if (init.method === 'DELETE') {
      if (name === state.fail) return new Response(null, { status: 403 });
      state.writes.push({ url, body: null });
      return new Response(null, { status: 204 });
    }
    return Response.json(
      state.mutate && name === 'feature/x' ? { ...row, merged: false } : row,
    );
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/projects/42')) return Response.json(project);
      if (url.includes('/repository/branches/')) return branch(url, init);
      if (url.includes('/repository/branches?')) {
        expect(init.cache).toBe('no-store');
        if (url.endsWith('page=2'))
          return Response.json(state.branches.slice(2));
        state.reads++;
        return Response.json(state.branches.slice(0, 2), {
          headers: { 'X-Next-Page': '2' },
        });
      }
      if (url.includes('/protected_branches')) {
        if (!init.method) return Response.json(state.rules);
        const body = init.body ? JSON.parse(String(init.body)) : null;
        state.writes.push({ url, body });
        if (!state.ignore) state.rules = body ? [rule(body.name)] : [];
        return body ? Response.json(body) : new Response(null, { status: 204 });
      }
      throw new Error(url);
    }),
  );
  return state;
}
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('branch manager rule confirmation', () => {
  it('protects an existing branch with maintainer-level access and no force-push', async () => {
    const state = stub();
    const branch = state.branches[2];
    const preview = await reviewProtection(repo, branch, true);
    expect(await applyProtection(repo, branch, preview.change!)).toBe(true);
    expect(state.writes).toEqual([
      {
        url: expect.stringContaining('/projects/42/protected_branches'),
        body: {
          name: 'feature/x',
          merge_access_level: 40,
          push_access_level: 40,
          allow_force_push: false,
        },
      },
    ]);
  });
  it('does not report an unverified write as applied', async () => {
    const state = stub();
    const branch = state.branches[2];
    const preview = await reviewProtection(repo, branch, true);
    state.ignore = true;
    expect(await applyProtection(repo, branch, preview.change!)).toBe(false);
    expect(state.writes).toHaveLength(1);
  });
  it('never removes wildcard or inherited rules from a branch action', async () => {
    const state = stub();
    const branch = state.branches[2];
    branch.protected = true;
    state.rules = [
      rule('feature/*'),
      { ...rule(branch.name, 2), inherited: true },
    ];
    await expect(
      reviewProtection(repo, { ...branch, name: 'feature/*' }, false),
    ).rejects.toThrow();
    const preview = await reviewProtection(repo, branch, false);
    expect(preview.blocked).toBe('files.noExactRule');
    expect(preview.review.related).toHaveLength(2);
    expect(preview.change).toBeUndefined();
    expect(state.writes).toHaveLength(0);
  });
  it.each(['head', 'grant', 'overlap', 'permission'])(
    'blocks stale %s after review',
    async (change) => {
      const state = stub();
      const branch = { ...state.branches[2], protected: true };
      state.branches[2] = { ...branch };
      state.rules = [rule(branch.name)];
      const preview = await reviewProtection(repo, branch, false);
      if (change === 'grant') state.rules[0].allow_force_push = true;
      if (change === 'overlap') state.rules.push(rule('*', 2));
      if (change === 'head')
        state.branches[2].commit = { ...branch.commit!, id: 'b'.repeat(40) };
      if (change === 'permission')
        state.project.permissions.project_access.access_level = 30;
      await expect(
        applyProtection(repo, branch, preview.change!),
      ).rejects.toThrow();
      expect(state.writes).toHaveLength(0);
    },
  );
  it('removes only the exact local rule by its encoded name', async () => {
    const state = stub();
    const branch = state.branches[2];
    branch.protected = true;
    state.rules = [rule(branch.name)];
    const preview = await reviewProtection(repo, branch, false);
    expect(await applyProtection(repo, branch, preview.change!)).toBe(true);
    expect(state.writes).toEqual([
      {
        url: expect.stringContaining('/protected_branches/feature%2Fx'),
        body: null,
      },
    ]);
  });
});

describe('merged branch cleanup', () => {
  const preview = () => reviewMerged(repo, 'team/app', 'main');
  it('reads all pages twice and deletes only reviewed merged heads, active last', async () => {
    const state = stub();
    const review = await preview();
    expect(review.branches.map((b) => b.name)).toEqual(['a', 'feature/x']);
    const progress = vi.fn();
    expect(await removeMerged(repo, review, 'a', () => false, progress)).toBe(
      'main',
    );
    expect(state.reads).toBe(2);
    expect(state.writes.map((w) => w.url.split('/branches/')[1])).toEqual([
      'feature%2Fx',
      'a',
    ]);
    expect(progress.mock.calls).toEqual([[1], [2]]);
  });
  it.each([
    'new',
    'head',
    'base',
    'permissions',
    'pending',
    'protected',
    'project',
  ])('stops on a changed %s before deletion', async (change) => {
    const state = stub();
    const review = await preview();
    if (change === 'new') state.branches.push(ref('extra'));
    if (change === 'head') state.branches[1].commit!.id = 'c'.repeat(40);
    if (change === 'base') state.branches[0].commit!.id = 'd'.repeat(40);
    if (change === 'permissions')
      state.project.permissions.project_access.access_level = 20;
    if (change === 'protected') state.branches[1].protected = true;
    if (change === 'project')
      state.project.path_with_namespace = 'team/renamed';
    await expect(
      removeMerged(repo, review, 'main', () => change === 'pending', vi.fn()),
    ).rejects.toThrow();
    expect(state.writes).toHaveLength(0);
  });
  it('detects a branch that stops being merged halfway through cleanup', async () => {
    const state = stub();
    const review = await preview();
    state.mutate = true;
    await expect(
      removeMerged(repo, review, 'main', () => false, vi.fn()),
    ).rejects.toMatchObject({ key: 'files.cleanupStopped' });
    expect(state.writes).toHaveLength(1);
  });
  it('exposes GitLab deletion failures', async () => {
    const state = stub();
    const review = await preview();
    state.fail = 'a';
    await expect(
      removeMerged(repo, review, 'main', () => false, vi.fn()),
    ).rejects.toThrow(/403/);
    expect(state.writes).toHaveLength(0);
  });
});
