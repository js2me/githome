import { afterEach, expect, it, vi } from 'vitest';
import type { TimeAction, TimeScope } from './contracts';
import { moreTime, readTime } from './report';
import { writeTime } from './write';

const scope: TimeScope = {
  connection: {
    id: 'test',
    gitlabUrl: 'https://git.example',
    gitToken: 'fixture',
  },
  projectId: 77,
  path: 'team/session',
  iid: 7,
  requestId: 101,
  userId: 21,
};
const signal = new AbortController().signal;
const valid = () => true;
const log: TimeAction = {
  kind: 'log',
  duration: '15m',
  summary: 'Pair review',
  spentAt: '2026-01-09T14:10:00.000Z',
};
afterEach(() => vi.unstubAllGlobals());
function fixture() {
  const user = { id: 'gid://gitlab/User/21', name: 'Alice', username: 'alice' };
  const entry = {
    id: 'gid://gitlab/Timelog/33',
    timeSpent: 900,
    spentAt: '2026-01-10T18:10:00Z',
    summary: 'Review',
    user,
    userPermissions: { deleteTimelog: true },
  };
  const project = {
    id: 77,
    path_with_namespace: 'team/session',
    permissions: { project_access: { access_level: 30 } },
    archived: false,
  };
  const stats = {
    time_estimate: 7200,
    total_time_spent: 1800,
    human_time_estimate: '2h',
    human_total_time_spent: '30m',
  };
  const mr = {
    id: 'gid://gitlab/MergeRequest/101',
    iid: '7',
    updatedAt: '2026-01-11T14:11:00Z',
    timeEstimate: 7200,
    totalTimeSpent: 1800,
    humanTimeEstimate: '2h',
    humanTotalTimeSpent: '30m',
    userPermissions: { adminMergeRequest: true },
    timelogs: {
      nodes: [entry],
      pageInfo: { hasNextPage: true, endCursor: 'more' },
    },
  };
  const data = {
    currentUser: { id: user.id },
    project: {
      id: 'gid://gitlab/Project/77',
      archived: false,
      mergeRequest: mr,
    },
  };
  const mutations: { query: string; body: unknown }[] = [];
  const state = { legacy: false, uncertain: false, repeat: false };
  const fetch = vi.fn(async (input: string, init: RequestInit) => {
    const path = String(input).split('/api/')[1];
    const body = init.body && JSON.parse(String(init.body));
    function graphql() {
      const { query, variables } = body;
      if (query.includes('query MrTimeReport')) {
        if (state.legacy)
          return Response.json({
            errors: [
              {
                message: 'older schema',
                extensions: { code: 'undefinedField' },
              },
            ],
          });
        const copy = structuredClone(data);
        if (variables.after) {
          expect(variables.after).toBe('more');
          const logs = copy.project.mergeRequest.timelogs;
          if (!state.repeat) logs.nodes[0].id = 'gid://gitlab/Timelog/34';
          logs.pageInfo.hasNextPage = false;
        }
        return Response.json({ data: copy });
      }
      mutations.push({ query, body: variables.input });
      if (state.uncertain) throw Error('lost response');
      const op = query.includes('mutation LogMrTime')
        ? 'timelogCreate'
        : 'timelogDelete';
      const id =
        op === 'timelogCreate' ? 'gid://gitlab/Timelog/90' : variables.input.id;
      return Response.json({
        data: { [op]: { timelog: { id, timeSpent: 900, user }, errors: [] } },
      });
    }
    if (path === 'graphql') return graphql();
    if (path === 'v4/projects/77') return Response.json(project);
    if (path === 'v4/user') return Response.json({ id: 21 });
    if (path.startsWith('v4/projects/77/merge_requests/7?'))
      return Response.json({
        id: 101,
        project_id: 77,
        iid: 7,
        updated_at: mr.updatedAt,
        time_stats: stats,
      });
    mutations.push({ query: path, body });
    if (state.uncertain) return Response.json({});
    return Response.json(stats);
  });
  vi.stubGlobal('fetch', fetch);
  return { entry, data, project, mr, mutations, state, stats, fetch };
}

it('uses the correct target and optional date for a time entry and authorizes the exact timelog before removal', async () => {
  const { mutations } = fixture();
  const report = await readTime(scope, signal);
  expect(report.stats.total_time_spent).toBe(1800);
  const next = await moreTime(scope, report, signal);
  expect(next.entries).toHaveLength(2);
  expect(next.next).toBeNull();
  await writeTime(scope, report, log, signal, valid);
  expect(mutations[0]).toEqual({
    query: expect.stringContaining('timelogCreate(input:$input)'),
    body: {
      issuableId: 'gid://gitlab/MergeRequest/101',
      timeSpent: '15m',
      summary: 'Pair review',
      spentAt: log.spentAt,
    },
  });
  await writeTime(
    scope,
    next,
    { kind: 'delete', entry: next.entries![1] },
    signal,
    valid,
  );
  expect(mutations[1]).toEqual({
    query: expect.stringContaining('timelogDelete(input:$input)'),
    body: { id: 'gid://gitlab/Timelog/34' },
  });
});

it.each([
  'project',
  'iid',
  'identity',
  'updated',
  'duration',
  'access',
  'entry',
  'delete',
  'archive',
  'account',
])('refuses stale %s before deleting an entry', async (change) => {
  const { entry, data, project, mr, mutations } = fixture();
  const report = await readTime(scope, signal);
  switch (change) {
    case 'project':
      project.path_with_namespace = 'other';
      break;
    case 'iid':
      mr.iid = '8';
      break;
    case 'identity':
      data.currentUser.id = 'gid://gitlab/User/22';
      break;
    case 'updated':
      mr.updatedAt = '2026-02-01T10:00:00Z';
      break;
    case 'duration':
      mr.totalTimeSpent++;
      break;
    case 'access':
      mr.userPermissions.adminMergeRequest = false;
      break;
    case 'entry':
      entry.summary = 'Changed';
      break;
    case 'delete':
      entry.userPermissions.deleteTimelog = false;
      break;
    case 'archive':
      project.archived = true;
      break;
  }
  let n = 0;
  await expect(
    writeTime(
      scope,
      report,
      { kind: 'delete', entry: report.entries![0] },
      signal,
      () => change !== 'account' || ++n === 1,
    ),
  ).rejects.toBeTruthy();
  expect(mutations).toEqual([]);
});

it('does not misrepresent other pages or another user as current entries', async () => {
  const { state, data, mutations } = fixture();
  const report = await readTime(scope, signal);
  state.repeat = true;
  await expect(moreTime(scope, report, signal)).rejects.toMatchObject({
    key: 'mrTime.changed',
  });
  data.currentUser.id = 'gid://gitlab/Timelog/21';
  await expect(readTime(scope, signal)).rejects.toMatchObject({
    key: 'mrTime.invalid',
  });
  expect(mutations).toHaveLength(0);
});

it('does not drop a negative sign or a requested date on a REST fallback', async () => {
  const { mutations, state, stats } = fixture();
  state.legacy = true;
  const report = await readTime(scope, signal);
  expect(report.entries).toBeUndefined();
  await expect(
    writeTime(scope, report, log, signal, valid),
  ).rejects.toMatchObject({ key: 'mrTime.invalid' });
  stats.total_time_spent = 900;
  state.legacy = false;
  const current = await readTime(scope, signal);
  await writeTime(
    scope,
    current,
    { kind: 'log', duration: '-15m', summary: 'Correction' },
    signal,
    valid,
  );
  expect(mutations).toEqual([
    {
      query: 'v4/projects/77/merge_requests/7/add_spent_time',
      body: { duration: '-15m', summary: 'Correction' },
    },
  ]);
});

it.each(['estimate', 'resetEstimate', 'resetSpent'] as const)(
  'checks REST results for %s',
  async (kind) => {
    const { stats, mutations } = fixture();
    const report = await readTime(scope, signal);
    const endpoint = {
      estimate: 'time_estimate',
      resetEstimate: 'reset_time_estimate',
      resetSpent: 'reset_spent_time',
    }[kind];
    if (kind === 'resetSpent') stats.total_time_spent = 0;
    else stats.time_estimate = kind === 'estimate' ? 9000 : 0;
    await writeTime(
      scope,
      report,
      kind === 'estimate' ? { kind, duration: '2.5h' } : { kind },
      signal,
      valid,
    );
    expect(mutations).toEqual([
      {
        query: `v4/projects/77/merge_requests/7/${endpoint}`,
        body: kind === 'estimate' ? { duration: '2h 30m' } : {},
      },
    ]);
  },
);

it('rechecks the pages shown to the user before resetting time', async () => {
  const { state, mutations } = fixture();
  const all = await moreTime(scope, await readTime(scope, signal), signal);
  state.repeat = true;
  await expect(
    writeTime(scope, all, { kind: 'resetSpent' }, signal, valid),
  ).rejects.toMatchObject({ key: 'mrTime.changed' });
  expect(mutations).toEqual([]);
});

it('shows a remaining negative adjustment and allows it to be corrected', async () => {
  const { mr, stats, mutations } = fixture();
  mr.totalTimeSpent = -900;
  mr.timelogs.nodes[0].timeSpent = -900;
  stats.total_time_spent = 0;
  const report = await readTime(scope, signal);
  expect(report.stats.total_time_spent).toBe(-900);
  await writeTime(scope, report, log, signal, valid);
  expect(mutations).toHaveLength(1);
});

it('disallows non-admin reset and estimates while still allowing Planner time entries', async () => {
  const { project, mr, mutations } = fixture();
  project.permissions.project_access.access_level = 15;
  mr.userPermissions.adminMergeRequest = false;
  const report = await readTime(scope, signal);
  expect(report.canLog).toBe(true);
  for (const command of [
    { kind: 'estimate', duration: '30m' },
    { kind: 'resetEstimate' },
    { kind: 'resetSpent' },
  ] as const)
    await expect(
      writeTime(scope, report, command, signal, valid),
    ).rejects.toMatchObject({ key: 'mrTime.denied' });
  await writeTime(scope, report, log, signal, valid);
  expect(mutations).toHaveLength(1);
});

it('does not retry a lost response or a non-confirming API result', async () => {
  const { state, mutations } = fixture();
  state.uncertain = true;
  const report = await readTime(scope, signal);
  await expect(
    writeTime(scope, report, log, signal, valid),
  ).rejects.toMatchObject({ key: 'mrTime.uncertain' });
  expect(mutations).toHaveLength(1);
  await expect(
    writeTime(scope, report, { kind: 'resetSpent' }, signal, valid),
  ).rejects.toMatchObject({ key: 'mrTime.uncertain' });
  expect(mutations).toHaveLength(2);
});

it('does not send out-of-range, future or zero time or a stale reset even if total time matches', async () => {
  const { entry, mutations } = fixture();
  const report = await readTime(scope, signal);
  for (const change of [
    { duration: '-2h' },
    { duration: '0m' },
    { summary: 'x'.repeat(256) },
    { duration: '99999h' },
    { spentAt: '2040-01-01T00:00:00Z' },
  ])
    await expect(
      writeTime(scope, report, { ...log, ...change }, signal, valid),
    ).rejects.toBeTruthy();
  entry.summary = 'Changed';
  await expect(
    writeTime(scope, report, { kind: 'resetSpent' }, signal, valid),
  ).rejects.toMatchObject({ key: 'mrTime.changed' });
  expect(mutations).toHaveLength(0);
});
