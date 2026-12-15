import { expect, it } from 'vitest';
import { messageFor } from '../monitor/poll';
import type { CiRule, Subscription } from '../subscription';
import { at, collect, now, subscription } from './reader';

const sha = 'a'.repeat(40);
const rule: CiRule = {
  id: 'all',
  source: 'all',
  ref: '',
  job: '',
  events: ['changed'],
};
const config = { rules: [rule] };
const run = {
  id: 10000001,
  ref: 'refs/merge-requests/1234/head',
  sha,
  status: 'success',
  created_at: at(3),
  updated_at: at(45),
};

it('shows the subject once per SHA, a compact MR ref and the exact pipeline target', () => {
  const running = { ...run, status: 'running', created_at: at(-10) };
  const first = collect(config, {}, [{ data: [running] }]);
  expect(first.urls).toHaveLength(1);
  const next = collect(
    config,
    first.snapshot,
    [
      {
        data: [run, { ...run, id: 10000002, ref: 'merge-requests/1234/merge' }],
      },
      {
        data: {
          id: sha,
          title: '  Исправить поиск  ',
          message: 'Подробнее\n\nОписание',
        },
      },
    ],
    now + 900_000,
  );
  expect(next.urls.slice(1)).toEqual([
    `/projects/3/repository/commits/${sha}?stats=false`,
  ]);
  expect(next.changes).toHaveLength(2);
  for (const change of next.changes) {
    const message = messageFor(
      { ...subscription, path: 'group/tools/portal' },
      change,
      { success: 'Успешно' },
    );
    expect(message.title).toBe('Успешно · portal !1234');
    expect(message.body).toBe(
      `Исправить поиск\ngroup/tools/portal #${change.pipelineId}`,
    );
    expect(message.target).toEqual({
      projectId: 3,
      connectionId: 'first',
      revision: 'version',
      pipelineId: change.pipelineId,
    });
  }
  expect(first.snapshot.ci?.runs[run.id].subject).toBeUndefined();
  const retry = collect(config, next.snapshot, [{ data: [running] }]);
  expect(retry.changes[0].subject).toBe('Исправить поиск');
  const rerun = collect(config, next.snapshot, [
    { data: [{ ...run, id: 10000003, created_at: at(901) }] },
  ]);
  expect(rerun.changes[0].subject).toBe('Исправить поиск');
});

it('uses the first nonempty line from job metadata for both events without another request', () => {
  const rules: CiRule[] = [
    rule,
    { ...rule, job: 'deploy', events: ['finished'] },
  ];
  const first = collect({ rules }, {}, [{ data: [] }]);
  const job = {
    id: 100,
    name: 'deploy',
    status: 'success',
    commit: {
      id: sha,
      title: ' ',
      message: '\nShip search\r\nPrivate details',
    },
  };
  const next = collect({ rules }, first.snapshot, [
    { data: [run] },
    { data: [job] },
  ]);
  expect(next.changes.map((item) => item.subject)).toEqual([
    'Ship search',
    'Ship search',
  ]);
  const message = messageFor(subscription, next.changes[1], {
    success: 'Passed',
  });
  expect(message.title).toBe('Passed · deploy · app !1234');
  expect(message.body).toBe('Ship search\nteam/app #10000001');
  expect(message.target?.jobId).toBe(100);
  expect(JSON.stringify(next.snapshot)).not.toContain('Private details');
});

it('keeps delivering status and context when commits are missing, inaccessible or malformed', () => {
  const first = collect(config, {}, [{ data: [] }]);
  const next = collect(config, first.snapshot, [
    {
      data: [
        run,
        { ...run, id: 2, sha: 'b'.repeat(40) },
        { ...run, id: 3, sha: 'c'.repeat(40) },
        { ...run, id: 4, sha: '../main' },
      ],
    },
    { data: null, missing: true },
    { data: null, unavailable: true },
  ]);
  expect(next.changes).toHaveLength(4);
  for (const change of next.changes) {
    const message = messageFor(subscription, change, { success: 'Passed' });
    expect(message.title).toBe('Passed · app !1234');
    expect(message.body).toBe(`team/app #${change.pipelineId}`);
  }
  const invalid = collect(config, first.snapshot, [
    { data: [{ ...run, sha: '../main' }] },
  ]);
  expect(invalid.urls).toHaveLength(1);
  expect(invalid.changes[0].subject).toBeUndefined();
  const wrong = collect(config, first.snapshot, [
    { data: [run] },
    { data: { id: 'b'.repeat(40), title: 'Wrong commit' } },
  ]);
  expect(wrong.changes[0].subject).toBeUndefined();
});

it('adds the latest commit subject only on a subscribed MR commit change', () => {
  const settings: Partial<Subscription> = { events: ['commits'] };
  const mr = {
    id: 7,
    iid: 3,
    state: 'opened',
    title: 'Search',
    sha: 'b'.repeat(40),
  };
  const first = collect(settings, {}, [{ data: [mr] }]);
  const next = collect(settings, first.snapshot, [
    { data: [{ ...mr, sha }] },
    { data: { message: 'Fix results\nDetails' } },
  ]);
  expect(
    messageFor(subscription, next.changes[0], { commits: 'New commits' }),
  ).toMatchObject({
    title: 'team/app !3',
    body: 'New commits · Fix results · Search',
    target: { iid: 3 },
  });
});

it('uses the original pipeline SHA when a job finishes between pipeline updates', () => {
  const rules: CiRule[] = [{ ...rule, job: 'test', events: ['failed'] }];
  const job = { id: 17, name: 'test', status: 'running' };
  const first = collect({ rules }, {}, [
    { data: [{ ...run, status: 'running' }] },
    { data: [job] },
  ]);
  const next = collect({ rules }, first.snapshot, [
    { data: [] },
    {
      data: [
        {
          ...job,
          status: 'failed',
          commit: { id: 'c'.repeat(40), title: 'Other' },
        },
      ],
    },
    { data: { id: sha, title: 'Test search' } },
  ]);
  expect(next.urls[2]).toContain(sha);
  expect(next.changes[0].subject).toBe('Test search');
});
