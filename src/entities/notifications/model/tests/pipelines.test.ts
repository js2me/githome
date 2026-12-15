import { expect, it } from 'vitest';
import { messageFor } from '../monitor/poll';
import type { CiRule } from '../subscription';
import { at, collect, now, subscription } from './reader';

const pipeline = {
  id: 10,
  status: 'running',
  ref: 'main',
  source: 'push',
  created_at: at(-30),
  updated_at: at(-2),
};
const rule: CiRule = {
  id: 'branch',
  source: 'branch',
  ref: 'main',
  job: '',
  events: ['changed'],
};
const deploy: CiRule = { ...rule, job: 'deploy', events: ['finished'] };
const job = { name: 'deploy', id: 54, status: 'running' };
const tag = { data: { id: 10, tag: false } };

it('does not issue any reads without selected events', () => {
  expect(collect({}, {}, [])).toEqual({ changes: [], snapshot: {}, urls: [] });
});

it('encodes a shared ref on every page without narrowing mixed rules', () => {
  const ref = "feature/team's-fix(1)+2";
  const rules = [
    { ...rule, ref },
    { ...deploy, ref },
  ];
  const { urls, snapshot } = collect({ rules }, {}, [{ data: [] }]);
  const next = collect({ rules }, snapshot, [
    { data: [pipeline], next: true },
    { data: [] },
  ]);
  for (const url of [...urls, ...next.urls])
    expect(new URL(url, 'https://example.org').searchParams.get('ref')).toBe(
      ref,
    );
  const mixed = collect({ rules: [...rules, rule] }, {}, [{ data: [] }]);
  expect(mixed.urls[0]).not.toContain('ref=');
});

it('matches only exact branches, resolves same-name tags and coalesces overlapping rules', () => {
  const config = {
    rules: [
      rule,
      { ...rule, id: 'fail', events: ['failed'] as CiRule['events'] },
    ],
  };
  const first = collect(config, {}, [
    {
      data: [
        pipeline,
        { ...pipeline, id: 13, ref: 'main-2' },
        { ...pipeline, id: 16 },
      ],
    },
  ]);
  expect(first.changes).toEqual([]);
  const runs = [
    { ...pipeline, status: 'failed' },
    { ...pipeline, id: 13, ref: 'main-2', status: 'failed' },
    { ...pipeline, id: 16, status: 'failed' },
  ];
  const next = collect(config, first.snapshot, [
    { data: runs },
    tag,
    { data: { id: 16, tag: true } },
  ]);
  expect(next.urls.slice(1)).toEqual([
    '/projects/3/pipelines/10',
    '/projects/3/pipelines/16',
  ]);
  expect(next.changes).toEqual([
    { pipelineId: 10, labels: ['failed'], text: 'main' },
  ]);
  expect(collect(config, next.snapshot, [{ data: runs }]).changes).toEqual([]);
  const retry = collect(config, next.snapshot, [{ data: [pipeline] }]);
  expect(retry.changes[0].labels).toEqual(['running']);
  expect(retry.urls).toHaveLength(1);
});

it('selects new MR pipelines, tag runs and manual status independently', () => {
  const rules: CiRule[] = [
    { ...rule, source: 'mr', events: ['started'] },
    { ...rule, source: 'tag', events: ['success'] },
    { ...rule, source: 'all', events: ['manual'] },
  ];
  const { snapshot } = collect({ rules }, {}, [{ data: [pipeline] }]);
  const recent = { ...pipeline, created_at: at(5) };
  const result = collect({ rules }, snapshot, [
    {
      data: [
        { ...pipeline, status: 'blocked' },
        { ...recent, id: 11, source: 'merge_request_event' },
        { ...recent, id: 12, ref: 'refs/merge-requests/9/head' },
        { ...recent, id: 13, status: 'success' },
        { ...recent, id: 14, status: 'success', tag: false },
        { ...pipeline, id: 17 },
      ],
    },
    tag,
    { data: { id: 13, tag: true } },
  ]);
  expect(result.changes.map((x) => x.pipelineId)).toEqual([10, 11, 12, 13]);
  expect(result.urls).toHaveLength(3);
});

it('detects a new job attempt finishing while its parent is unchanged, without duplicate messages', () => {
  const rules: CiRule[] = [
    deploy,
    { ...deploy, id: 'success', source: 'all', events: ['success'] },
  ];
  const first = collect({ rules }, {}, [
    { data: [pipeline] },
    tag,
    { data: [job] },
  ]);
  expect(first.changes).toEqual([]);
  const final = { ...job, status: 'success' };
  const second = collect(
    { rules },
    first.snapshot,
    [{ data: [] }, { data: [final, { ...final, id: 39, name: 'build' }] }],
    now + 60000,
  );
  expect(second.urls[1]).toContain(
    '/projects/3/pipelines/10/jobs?include_retried=true',
  );
  expect(second.changes).toHaveLength(1);
  const message = messageFor(subscription, second.changes[0], {
    success: 'Готово',
  });
  expect(message.body).toBe('Готово · deploy · main');
  expect(message.target).toMatchObject({
    connectionId: 'first',
    projectId: 3,
    pipelineId: 10,
    jobId: 54,
  });
  const retried = { ...job, id: 56, status: 'canceled' };
  const third = collect({ rules }, second.snapshot, [
    { data: [] },
    { data: [retried, final] },
  ]);
  expect(third.changes.map((x) => x.jobId)).toEqual([56]);
  const last = [
    { data: [{ ...pipeline, status: 'canceled' }] },
    { data: [final, retried] },
  ];
  expect(collect({ rules }, third.snapshot, last).changes).toEqual([]);
});

it('filters failures, ignores unselected jobs and releases missing runs', () => {
  const rules: CiRule[] = [{ ...deploy, events: ['failed'] }];
  const first = collect({ rules }, {}, [
    { data: [pipeline] },
    tag,
    { data: [] },
  ]);
  const second = collect({ rules }, first.snapshot, [
    { data: [] },
    {
      data: [
        { ...job, status: 'success' },
        { ...job, id: 55, status: 'failed' },
        { ...job, id: 56, name: 'build', status: 'failed' },
      ],
    },
  ]);
  expect(second.changes.map((x) => x.jobId)).toEqual([55]);
  const gone = collect({ rules }, second.snapshot, [
    { data: [] },
    { data: null, missing: true },
  ]);
  expect(collect({ rules }, gone.snapshot, [{ data: [] }]).urls).toHaveLength(
    1,
  );
});

it('skips historical job lists and unrelated refs even during the initial scan', () => {
  const rules = [deploy];
  const result = collect({ rules }, {}, [
    {
      data: [
        { ...pipeline, status: 'success' },
        { ...pipeline, id: 11, ref: 'feature/main' },
        { ...pipeline, id: 12, source: 'merge_request_event' },
      ],
    },
  ]);
  expect(result.urls).toHaveLength(1);
  expect(result.changes).toEqual([]);
});
