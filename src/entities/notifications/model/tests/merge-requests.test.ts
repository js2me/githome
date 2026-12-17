import { expect, it } from 'vitest';
import { formatReviewedFiles } from '@/shared/lib/reviewed-files/note';
import { messageFor } from '../monitor/poll';
import { mergeEvents, reviewEvents, type Subscription } from '../subscription';
import { at, collect, now, subscription } from './reader';

const all: Partial<Subscription> = { events: [...mergeEvents] };
const mr = {
  id: 20,
  iid: 4,
  updated_at: at(-1),
  created_at: at(-40),
  state: 'opened',
  sha: 'a',
  title: 'Fix checkout',
  draft: true,
  author: { id: 7 },
  reviewers: [] as { id: number }[],
};

it('silently baselines, compares states, coalesces and ignores repeated rows', () => {
  const first = collect(all, {}, [{ data: [mr] }]);
  expect(first.changes).toEqual([]);
  expect(first.urls).toHaveLength(1);
  expect(first.urls[0]).not.toContain('updated_after');
  const next = { ...mr, draft: false, sha: 'b', updated_at: at(4) };
  const update = collect(
    all,
    first.snapshot,
    [{ data: [next, next] }],
    now + 5000,
  );
  expect(update.changes).toEqual([
    { iid: 4, labels: ['ready', 'commits'], text: 'Fix checkout' },
  ]);
  expect(decodeURIComponent(update.urls[0])).toContain(
    `updated_after=${at(-2)}`,
  );
  expect(collect(all, update.snapshot, [{ data: [next] }]).changes).toEqual([]);
  const closed = collect(all, update.snapshot, [
    { data: [{ ...next, state: 'closed' }] },
  ]);
  expect(closed.changes[0].labels).toEqual(['closed']);
  const reopened = collect(all, closed.snapshot, [{ data: [next] }]);
  expect(reopened.changes[0].labels).toEqual(['reopened']);
  const merged = collect(all, reopened.snapshot, [
    { data: [{ ...next, state: 'merged' }] },
  ]);
  expect(merged.changes[0].labels).toEqual(['merged']);
  expect(first.snapshot.merge?.requests[4]?.draft).toBe(true);
});

it('only loads discussions on a relevant update and ignores own and GitHome bookkeeping notes', () => {
  const config: Partial<Subscription> = {
    scope: 'reviewer',
    events: [...reviewEvents],
  };
  const { snapshot } = collect(config, {}, [
    { data: { id: 7 } },
    { data: [mr] },
  ]);
  const other = {
    ...mr,
    id: 22,
    iid: 6,
    reviewers: [{ id: 1 }],
    updated_at: at(2),
  };
  const assigned = { ...mr, reviewers: [{ id: 7 }], updated_at: at(2) };
  const note = (id: number, body: string, system = true) => ({
    id,
    body,
    system,
    author: { id: 6 },
    created_at: at(id),
  });
  const old = note(-1, 'approved this merge request');
  const previous = {
    id: 'first',
    notes: [
      old,
      note(1, 'requested review from @me'),
      { ...note(2, 'mine', false), author: { id: 7 } },
      note(3, formatReviewedFiles([]), false),
    ],
  };
  const first = collect(
    config,
    snapshot,
    [{ data: [other, assigned] }, { data: [previous] }],
    now + 4000,
  );
  expect(first.changes[0].labels).toEqual(['assigned']);
  expect(first.urls).toHaveLength(2);
  expect(first.urls[1]).toMatch(/merge_requests\/4\/discussions/);
  const changed = { ...assigned, updated_at: at(14) };
  const notes = [
    {
      id: 'first',
      notes: [...previous.notes, note(6, 'second comment', false)],
    },
    { id: 'new', notes: [note(7, 'new thread', false)] },
    {
      id: 'system',
      notes: [
        note(8, 'requested review from @me'),
        note(9, 'approved this merge request'),
        note(10, 'unapproved this merge request'),
        note(11, 'requested changes on this merge request'),
      ],
    },
  ];
  const second = collect(
    config,
    first.snapshot,
    [{ data: [changed] }, { data: notes }],
    now + 15000,
  );
  expect(second.changes).toHaveLength(1);
  expect(second.changes[0].labels).toEqual([
    'requested',
    'comment',
    'reply',
    'approved',
    'unapproved',
    'changes',
  ]);
  expect(
    collect(config, second.snapshot, [{ data: [changed] }]).changes,
  ).toEqual([]);
  expect(
    collect(config, second.snapshot, [
      { data: [{ ...changed, updated_at: at(16) }] },
      { data: notes },
    ]).changes,
  ).toEqual([]);
});

it('distinguishes repeated review requests and approval resets from new assignments', () => {
  const config: Partial<Subscription> = {
    events: ['assigned', 'requested', 'unapproved'],
  };
  const { snapshot } = collect(config, {}, [{ data: [mr] }]);
  const notes = [
    'requested a new review from @alex',
    'reset approvals from @alex by pushing to the branch',
  ].map((body, i) => ({
    id: 10 + i,
    body,
    system: true,
    created_at: at(i + 1),
  }));
  const next = collect(config, snapshot, [
    { data: [{ ...mr, reviewers: [{ id: 9 }], updated_at: at(3) }] },
    { data: [{ id: 'changes', notes }] },
  ]);
  expect(next.changes[0].labels).toEqual([
    'assigned',
    'requested',
    'unapproved',
  ]);
});

it('matches the authenticated author, remembers the user and uses creation time for unknown old MRs', () => {
  const config: Partial<Subscription> = { scope: 'mine', events: ['opened'] };
  const { snapshot } = collect(config, {}, [{ data: { id: 7 } }, { data: [] }]);
  const newer = { ...mr, id: 27, iid: 6, created_at: at(2) };
  const result = collect(config, snapshot, [
    { data: [mr, newer, { ...newer, id: 29, iid: 8, author: { id: 3 } }] },
  ]);
  expect(result.urls).toHaveLength(1);
  expect(result.urls[0]).toContain('scope=created_by_me');
  expect(result.changes).toEqual([
    { iid: 6, labels: ['opened'], text: mr.title },
  ]);
  expect(
    messageFor(subscription, result.changes[0], { opened: 'Открытие' }),
  ).toEqual({
    title: 'team/app !6',
    body: 'Открытие · Fix checkout',
    target: {
      connectionId: 'first',
      revision: 'version',
      projectId: 3,
      iid: 6,
    },
  });
});

it('follows incremental pages without alerting for overlapping items or trusting malformed data', () => {
  const config: Partial<Subscription> = { events: ['opened'] };
  const baseline = collect(config, {}, [{ data: [], next: true }]);
  const next = { ...mr, created_at: at(1) };
  const { changes, urls } = collect(config, baseline.snapshot, [
    { data: [next], next: true },
    { data: [next, { ...next, id: 21, iid: 5 }] },
  ]);
  expect(changes.map((item) => item.iid)).toEqual([4, 5]);
  expect(urls[1]).toContain('page=2');
  expect(() =>
    collect(config, baseline.snapshot, [
      { data: [next], next: true },
      { data: [next] },
    ]),
  ).toThrow('Repeated');
  expect(() =>
    collect(config, baseline.snapshot, [{ data: { error: 'forbidden' } }]),
  ).toThrow('Invalid');
});

it('accepts approvals through five minutes inclusive and tracks them across polls', () => {
  const config: Partial<Subscription> = { events: ['approved'] };
  const first = collect(config, {}, [{ data: [mr] }]);
  const approval = {
    id: 1,
    system: true,
    body: 'approved this merge request',
    created_at: at(1),
  };
  const pages = [
    { data: [{ ...mr, updated_at: at(2) }] },
    { data: [{ id: 'a', notes: [approval] }] },
  ];
  const exact = collect(config, first.snapshot, pages, now + 301_000);
  expect(exact.changes.map((change) => change.labels)).toEqual([['approved']]);
  const expired = collect(config, first.snapshot, pages, now + 301_001);
  expect(expired.changes).toEqual([]);
  expect(expired.snapshot.merge?.requests[4].lastNote).toBe(1);
  const repeated = collect(
    config,
    exact.snapshot,
    [{ data: [{ ...mr, updated_at: at(302) }] }, pages[1]],
    now + 302_000,
  );
  expect(repeated.changes).toEqual([]);
  const renewed = collect(
    config,
    repeated.snapshot,
    [
      { data: [{ ...mr, updated_at: at(305) }] },
      {
        data: [
          {
            id: 'a',
            notes: [
              approval,
              {
                ...approval,
                id: 2,
                created_at: at(303),
                body: 'unapproved this merge request',
              },
              { ...approval, id: 3, created_at: at(304) },
            ],
          },
        ],
      },
    ],
    now + 305_000,
  );
  expect(renewed.changes.map((change) => change.labels)).toEqual([
    ['approved'],
  ]);
});

it('keeps comments when the approval expired during a long polling gap', () => {
  const config: Partial<Subscription> = { events: ['approved', 'comment'] };
  const first = collect(config, {}, [{ data: { id: 7 } }, { data: [mr] }]);
  const next = collect(
    config,
    first.snapshot,
    [
      { data: [{ ...mr, updated_at: at(899) }] },
      {
        data: [
          {
            id: 'a',
            notes: [
              {
                id: 1,
                system: true,
                body: 'approved this merge request',
                created_at: at(1),
              },
            ],
          },
          {
            id: 'b',
            notes: [
              {
                id: 2,
                author: { id: 8 },
                body: 'Question',
                created_at: at(899),
              },
            ],
          },
        ],
      },
    ],
    now + 900_000,
  );
  expect(next.changes.map((change) => change.labels)).toEqual([['comment']]);
});
