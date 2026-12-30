import { expect, it } from 'vitest';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { emptyDraft, fieldsApplied, planEdit, validDraft } from './plan';

const user = (id: number) => ({
  id,
  name: `User ${id}`,
  username: `user${id}`,
});
const choice = (id: number) => ({ id: String(id), name: user(id).name });
const request: GitLabMergeRequestDC = {
  id: 12,
  iid: 2,
  title: 'Release',
  state: 'opened',
  source_branch: 'dev',
  target_branch: 'main',
  updated_at: '2026-12-30',
  web_url: 'https://example.test',
  assignees: [user(10)],
  reviewers: [user(11), user(12)],
  subscribed: true,
  labels: ['backend', 'migration'],
  milestone: { id: 4, title: 'v2' },
};
const backend = { id: '7', name: 'backend' };
const urgent = { id: '8', name: 'urgent' };

it('requires an explicitly selected action and valid action arguments', () => {
  const draft = emptyDraft();
  expect(validDraft(draft)).toBe(false);
  draft.state = 'close';
  expect(validDraft(draft)).toBe(true);
  draft.assignees.kind = 'set';
  expect(validDraft(draft)).toBe(false);
  draft.assignees.items = [choice(21)];
  expect(validDraft(draft)).toBe(true);
  draft.removeLabels = [urgent];
  draft.addLabels = [urgent];
  expect(validDraft(draft)).toBe(false);
});

it('plans additive and subtractive changes from each individual MR', () => {
  const draft = emptyDraft();
  draft.assignees = { kind: 'add', items: [choice(10), choice(13)] };
  draft.reviewers = { kind: 'remove', items: [choice(12)] };
  draft.addLabels = [backend, urgent];
  draft.removeLabels = [{ id: '5', name: 'migration' }];
  draft.milestone = { kind: 'set', items: [{ id: '8', name: 'v3' }] };
  draft.state = 'close';
  draft.subscription = 'unsubscribe';
  const plan = planEdit(request, draft);
  expect(plan.fields).toEqual({
    assignee_ids: [10, 13],
    reviewer_ids: [11],
    state_event: 'close',
    milestone_id: 8,
    add_labels: 'urgent',
    remove_labels: 'migration',
  });
  expect(plan.subscribe).toBe(false);
  expect(plan.verifyLabels).toEqual([urgent]);
  expect(plan.lines).toHaveLength(7);
  expect(plan.lines.join(' ')).toContain('User 10 → User 10, User 13');
  expect(plan.lines.join(' ')).toContain('v2 → v3');
  expect(request.assignees).toEqual([user(10)]);
  expect(request.labels).toEqual(['backend', 'migration']);
  expect(fieldsApplied(request, plan.fields)).toBe(false);
  expect(
    fieldsApplied(
      {
        ...request,
        state: 'closed',
        assignees: [user(13), user(10)],
        reviewers: [user(11)],
        milestone: { id: 8, title: 'v3' },
        labels: ['backend', 'urgent'],
      },
      plan.fields,
    ),
  ).toBe(true);
});

it('does not resend untouched fields or already matching values', () => {
  const draft = emptyDraft();
  draft.state = 'reopen';
  draft.reviewers = { kind: 'set', items: [choice(12), choice(11)] };
  draft.assignees = { kind: 'remove', items: [choice(12)] };
  draft.subscription = 'subscribe';
  draft.addLabels = [backend];
  draft.removeLabels = [urgent];
  draft.milestone = { kind: 'set', items: [{ id: '4', name: 'v2' }] };
  expect(planEdit(request, draft)).toEqual({ fields: {}, lines: [] });
  draft.state = 'close';
  expect(planEdit(request, draft).fields).toEqual({ state_event: 'close' });
});

it('clears only the requested fields and verifies empty replies explicitly', () => {
  const draft = emptyDraft();
  draft.assignees.kind = 'clear';
  draft.milestone.kind = 'clear';
  const plan = planEdit(request, draft);
  expect(plan.fields).toEqual({ assignee_ids: [], milestone_id: 0 });
  expect(
    fieldsApplied(
      { ...request, assignees: undefined, milestone: undefined },
      plan.fields,
    ),
  ).toBe(false);
  expect(
    fieldsApplied({ ...request, assignees: [], milestone: null }, plan.fields),
  ).toBe(true);
});

it('keeps scoped labels unless the previous value is explicitly removed', () => {
  const label = 'phase::ui::done';
  const draft = emptyDraft();
  draft.addLabels = [{ id: '11', name: label }];
  const old = { id: '12', name: 'phase::ui::review' };
  const current = { ...request, labels: [old.name, 'phase::api::review'] };
  expect(() => planEdit(current, draft)).toThrow('scopeConflict');
  draft.removeLabels = [old];
  expect(planEdit(current, draft).fields).toEqual({
    add_labels: label,
    remove_labels: old.name,
  });
});

it('does not infer missing assignments or unknown status transitions', () => {
  const draft = emptyDraft();
  draft.state = 'close';
  expect(() => planEdit({ ...request, state: 'merged' }, draft)).toThrow(
    'unsupported',
  );
  draft.state = 'keep';
  draft.assignees.kind = 'clear';
  expect(() => planEdit({ ...request, assignees: undefined }, draft)).toThrow(
    'unsupported',
  );
  expect(() => planEdit({ ...request, assignees: [{}] }, draft)).toThrow(
    'unsupported',
  );
  draft.assignees.kind = 'keep';
  draft.addLabels = [{ id: '50', name: 'one,two' }];
  expect(() => planEdit(request, draft)).toThrow('unsupported');
  draft.addLabels = [];
  draft.subscription = 'unsubscribe';
  expect(() => planEdit({ ...request, subscribed: undefined }, draft)).toThrow(
    'unsupported',
  );
});
