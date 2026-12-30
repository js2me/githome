import { afterEach, describe, expect, it, vi } from 'vitest';
import { readTargetRules } from './read';
import {
  type TargetChange,
  type TargetRule,
  targetForSource,
  validDestination,
  validTargetName,
} from './rules';
import { changeTargetRule } from './write';

const scope = {
  connection: {
    id: 'git',
    provider: 'gitlab',
    gitlabUrl: 'https://example.test',
    gitToken: 'fixture',
  },
  projectId: 27,
  projectPath: 'team/portal',
} as const;
const signal = new AbortController().signal;
const gid = (id: number) => `gid://gitlab/Projects::TargetBranchRule/${id}`;
const rule = (id: number, name: string, targetBranch = 'develop') => ({
  id: gid(id),
  name,
  targetBranch,
});
const rules = [
  rule(9, 'feature/*'),
  rule(1, 'feature/login', 'stable'),
  rule(3, 'release/*', 'main'),
];
const original = {
  projectId: 27,
  projectPath: 'team/portal',
  actor: 'gid://gitlab/User/49',
  editable: true,
  rules,
};
const create = {
  type: 'create',
  name: 'fix/*',
  targetBranch: 'release/v2',
} as const;
const remove = { type: 'delete', id: gid(1) } as const;
const added = rule(10, create.name, create.targetBranch);
const page = (
  nodes: (TargetRule | null)[] = rules,
  count = nodes.length,
  after?: string,
) => ({
  currentUser: { id: original.actor },
  project: {
    id: 'gid://gitlab/Project/27',
    fullPath: 'team/portal',
    archived: false,
    markedForDeletion: false,
    userPermissions: { adminProject: true },
    licensedFeatureAvailability: { available: true },
    targetBranchRules: {
      count,
      nodes,
      pageInfo: { hasNextPage: !!after, endCursor: after },
    },
  },
});
function fixture(...responses: unknown[]) {
  const calls: { query: string; variables: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    if (url.endsWith('/api/graphql')) {
      const payload = JSON.parse(String(init.body));
      calls.push(payload);
      const result = responses.shift();
      if (result instanceof Error) throw result;
      return Response.json({ data: result ?? null });
    }
    if (url.endsWith('/api/v4/projects/27/repository/branches/release%2Fv2'))
      return Response.json({ name: 'release/v2' });
    return Response.json({ name: 'other' });
  });
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

describe('Target branch routing', () => {
  it.each([
    ['feature/login', 'develop'],
    ['feature/foo/bar', 'develop'],
    ['Feature/login', undefined],
    ['release/v2', 'main'],
    ['prefix/feature/a', undefined],
    ['', undefined],
  ] as const)(
    'selects the first rule matching %s in server order',
    (source, expected) => {
      expect(targetForSource(rules, source)?.targetBranch).toBe(expected);
    },
  );
  it.each(['*', 'feature/*', 'release-*.beta', 'v*_foo', 'prod'] as const)(
    'accepts GitLab source pattern %s',
    (name) => {
      expect(validTargetName(name)).toBe(true);
    },
  );
  it.each([
    '',
    'wrong branch',
    'feature/../test',
    'привет',
    'issue+1',
    'feature/?',
  ] as const)('rejects unsupported pattern %s', (name) => {
    expect(validTargetName(name)).toBe(false);
  });
  it('requires exact destination branch names', () => {
    expect(validDestination('проект/ветка')).toBe(true);
    for (const name of [
      '',
      '*',
      'a/*',
      '..',
      '@',
      'HEAD',
      'feature/..',
      'x'.repeat(256),
    ])
      expect(validDestination(name)).toBe(false);
  });
  it('reads the full list without sorting or dropping priority across pages', async () => {
    const calls = fixture(
      page(rules.slice(0, 1), 3, 'more'),
      page(rules.slice(1), 3),
    );
    await expect(readTargetRules(scope, signal)).resolves.toEqual(original);
    expect(calls.map((item) => item.variables)).toEqual([
      { path: scope.projectPath },
      { path: scope.projectPath, after: 'more' },
    ]);
    expect(calls[0].query).toContain('TARGET_BRANCH_RULES');
  });
  it.each([
    [page([null])],
    [page([rules[0], rules[0]])],
    [page([rules[0], rule(12, rules[0].name)])],
    [page([rules[0]], 2)],
    [page([], 1, 'cursor')],
    [page([rules[0]], 3, 'cursor'), page([rules[1]], 3, 'cursor')],
    [page([rules[0]], 2, 'cursor'), page([rules[1]], 3)],
    [page([{ ...rules[0], id: 'gid://gitlab/MergeRequest/9' }])],
  ])('does not route from a partial or ambiguous list %#', async (...pages) => {
    fixture(...pages);
    await expect(readTargetRules(scope, signal)).rejects.toMatchObject({
      key: 'targetRules.changed',
    });
  });
});

describe('Project target rule mutations', () => {
  it('adds only the selected rule and verifies the updated list', async () => {
    const calls = fixture(
      page(),
      {
        projectTargetBranchRuleCreate: { errors: [], targetBranchRule: added },
      },
      page([...rules, added]),
    );
    await expect(
      changeTargetRule(scope, original, create, signal),
    ).resolves.toEqual({ ...original, rules: [...rules, added] });
    expect(calls).toHaveLength(3);
    expect(calls[1].variables).toEqual({
      input: {
        projectId: 'gid://gitlab/Project/27',
        name: 'fix/*',
        targetBranch: 'release/v2',
      },
    });
    expect(calls[1].query).toContain('projectTargetBranchRuleCreate');
  });
  it('deletes exactly the confirmed rule by GraphQL identifier', async () => {
    const calls = fixture(
      page(),
      { projectTargetBranchRuleDestroy: { errors: [] } },
      page([rules[0], rules[2]]),
    );
    const result = await changeTargetRule(scope, original, remove, signal);
    expect(result.rules).toEqual([rules[0], rules[2]]);
    expect(calls[1].variables).toEqual({ input: { id: rules[1].id } });
    expect(calls[1].query).toContain('projectTargetBranchRuleDestroy');
  });
  it.each([
    { archived: true },
    { markedForDeletion: true },
    { id: 'gid://gitlab/Project/79' },
    { userPermissions: { adminProject: false } },
    { licensedFeatureAvailability: { available: false } },
    { fullPath: 'renamed/portal' },
    { targetBranchRules: page([...rules].reverse()).project.targetBranchRules },
  ])(
    'does not submit after a change in access, state, or rules %o',
    async (change) => {
      const snapshot = page();
      const calls = fixture({
        ...snapshot,
        project: { ...snapshot.project, ...change },
      });
      await expect(
        changeTargetRule(scope, original, remove, signal),
      ).rejects.toThrow();
      expect(calls).toHaveLength(1);
    },
  );
  it('does not submit for a different actor or project', async () => {
    const calls = fixture({
      ...page(),
      currentUser: { id: 'gid://gitlab/User/3' },
    });
    await expect(
      changeTargetRule(scope, original, remove, signal),
    ).rejects.toThrow();
    await expect(
      changeTargetRule({ ...scope, projectId: 52 }, original, create, signal),
    ).rejects.toThrow();
    expect(calls).toHaveLength(1);
  });
  it.each([
    { ...create, name: 'feature/*' },
    { ...create, targetBranch: 'missing' },
    { ...create, targetBranch: '../bad' },
    { ...create, name: 'bad!' },
    { type: 'delete', id: gid(41) },
  ] satisfies TargetChange[])(
    'refuses incompatible choices %o',
    async (change) => {
      const calls = fixture();
      await expect(
        changeTargetRule(scope, original, change, signal),
      ).rejects.toThrow();
      expect(calls).toEqual([]);
    },
  );
  it.each([
    [null],
    [new Error('network')],
    [{ projectTargetBranchRuleDestroy: {} }],
    [{ projectTargetBranchRuleDestroy: { errors: [] } }, page()],
  ])(
    'does not repeat a mutation after an ambiguous result %#',
    async (...responses) => {
      const calls = fixture(page(), ...responses);
      await expect(
        changeTargetRule(scope, original, remove, signal),
      ).rejects.toMatchObject({ key: 'targetRules.unconfirmed' });
      expect(
        calls.filter((item) => item.query.startsWith('mutation')),
      ).toHaveLength(1);
    },
  );
  it('surfaces an explicit rejection without exposing the raw API response', async () => {
    fixture(page(), {
      projectTargetBranchRuleCreate: { errors: ['private server message'] },
    });
    await expect(
      changeTargetRule(scope, original, create, signal),
    ).rejects.toMatchObject({ key: 'targetRules.rejected' });
  });
});
