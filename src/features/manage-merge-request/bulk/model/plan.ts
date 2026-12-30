import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import {
  BulkBlocked,
  type BulkFields,
} from '@/shared/api/gitlab/endpoints/merge-requests/bulk/edit';
import { t } from '@/shared/lib/i18n';
import type { Choice } from '../../model/picker';

export type Assignment = 'assignees' | 'reviewers';
export type ChangeKind = 'keep' | 'add' | 'remove' | 'set' | 'clear';
export interface Values {
  kind: ChangeKind;
  items: Choice[];
}
export interface BulkDraft {
  state: 'keep' | 'close' | 'reopen';
  subscription: 'keep' | 'subscribe' | 'unsubscribe';
  assignees: Values;
  reviewers: Values;
  milestone: Values;
  addLabels: Choice[];
  removeLabels: Choice[];
}
export const emptyDraft = (): BulkDraft => ({
  state: 'keep',
  subscription: 'keep',
  assignees: { kind: 'keep', items: [] },
  reviewers: { kind: 'keep', items: [] },
  milestone: { kind: 'keep', items: [] },
  addLabels: [],
  removeLabels: [],
});

export const needsValues = (kind: ChangeKind) =>
  kind !== 'keep' && kind !== 'clear';
export function validDraft(draft: BulkDraft) {
  const groups = [draft.assignees, draft.reviewers, draft.milestone];
  return (
    (draft.state !== 'keep' ||
      draft.subscription !== 'keep' ||
      draft.addLabels.length > 0 ||
      draft.removeLabels.length > 0 ||
      groups.some((group) => group.kind !== 'keep')) &&
    groups.every(
      (group) => !needsValues(group.kind) || group.items.length > 0,
    ) &&
    !draft.addLabels.some((item) =>
      draft.removeLabels.some((other) => item.id === other.id),
    )
  );
}

export interface EditPlan {
  fields: BulkFields;
  subscribe?: boolean;
  verifyLabels?: Choice[];
  lines: string[];
}
const sameIds = (left: number[], right: number[]) =>
  left.length === right.length && left.every((id) => right.includes(id));
function userChanges(
  mr: GitLabMergeRequestDC,
  name: Assignment,
  group: Values,
  plan: EditPlan,
) {
  if (group.kind === 'keep') return;
  const assigned = mr[name];
  const current = assigned?.map((user) => Number(user.id));
  const ids = group.items.map((user) => Number(user.id));
  if (
    !assigned ||
    !current ||
    [...current, ...ids].some((id) => !Number.isSafeInteger(id) || id <= 0)
  )
    throw new BulkBlocked('unsupported');
  const next =
    group.kind === 'clear'
      ? []
      : group.kind === 'remove'
        ? current.filter((id) => !ids.includes(id))
        : group.kind === 'add'
          ? [...new Set([...current, ...ids])]
          : ids;
  if (sameIds(current, next)) return;
  if (name === 'assignees') plan.fields.assignee_ids = next;
  else plan.fields.reviewer_ids = next;
  const people = new Map(
    assigned.map((user) => [
      Number(user.id),
      user.name || user.username || `#${user.id}`,
    ]),
  );
  for (const item of group.items) people.set(Number(item.id), item.name);
  const names = (values: number[]) =>
    values.map((id) => people.get(id)).join(', ') || '—';
  plan.lines.push(
    `${t(name === 'assignees' ? 'review.assignees' : 'review.reviewers')} · ${names(current)} → ${names(next)}`,
  );
}
function labelChanges(
  mr: GitLabMergeRequestDC,
  draft: BulkDraft,
  plan: EditPlan,
) {
  const finalLabels = [
    ...(mr.labels ?? []).filter(
      (name) => !draft.removeLabels.some((item) => item.name === name),
    ),
    ...draft.addLabels.map((item) => item.name),
  ];
  const scope = (name: string) =>
    name.slice(0, name.lastIndexOf('::')).toLowerCase();
  for (const item of draft.addLabels) {
    if (
      item.name.includes('::') &&
      finalLabels.some(
        (name) =>
          name !== item.name &&
          name.includes('::') &&
          scope(name) === scope(item.name),
      )
    ) {
      throw new BulkBlocked('scopeConflict');
    }
  }
  for (const field of ['addLabels', 'removeLabels'] as const) {
    if (!draft[field].length) continue;
    if (!mr.labels) throw new BulkBlocked('unsupported');
    const add = field === 'addLabels';
    const names = draft[field]
      .map((item) => item.name)
      .filter((name) => mr.labels!.includes(name) !== add);
    if (!names.length) continue;
    if (names.some((name) => !name.trim() || name.includes(',')))
      throw new BulkBlocked('unsupported');
    if (add) {
      plan.fields.add_labels = names.join(',');
      plan.verifyLabels = draft.addLabels.filter((item) =>
        names.includes(item.name),
      );
    } else plan.fields.remove_labels = names.join(',');
    plan.lines.push(
      `${t(add ? 'mrBulk.addLabels' : 'mrBulk.removeLabels')} · ${names.join(', ')}`,
    );
  }
}

export function planEdit(mr: GitLabMergeRequestDC, draft: BulkDraft) {
  const plan: EditPlan = { fields: {}, lines: [] };
  if (draft.state !== 'keep') {
    if (!['opened', 'closed'].includes(mr.state))
      throw new BulkBlocked('unsupported');
    if ((mr.state === 'opened') === (draft.state === 'close')) {
      plan.fields.state_event = draft.state;
      plan.lines.push(
        t(draft.state === 'close' ? 'mrBulk.close' : 'mrBulk.reopen'),
      );
    }
  }
  userChanges(mr, 'assignees', draft.assignees, plan);
  userChanges(mr, 'reviewers', draft.reviewers, plan);
  labelChanges(mr, draft, plan);
  const milestone = draft.milestone;
  if (milestone.kind !== 'keep') {
    const next =
      milestone.kind === 'clear' ? 0 : Number(milestone.items[0]?.id);
    if (!Number.isSafeInteger(next) || next < 0 || mr.milestone === undefined)
      throw new BulkBlocked('unsupported');
    if ((mr.milestone?.id ?? 0) !== next) {
      plan.fields.milestone_id = next;
      plan.lines.push(
        `${t('issues.milestone')} · ${mr.milestone?.title ?? '—'} → ${next ? milestone.items[0].name : '—'}`,
      );
    }
  }
  if (draft.subscription !== 'keep') {
    if (typeof mr.subscribed !== 'boolean')
      throw new BulkBlocked('unsupported');
    if (mr.subscribed !== (draft.subscription === 'subscribe')) {
      plan.subscribe = draft.subscription === 'subscribe';
      plan.lines.push(
        t(plan.subscribe ? 'issues.subscribe' : 'issues.unsubscribe'),
      );
    }
  }
  return plan;
}

export function fieldsApplied(mr: GitLabMergeRequestDC, fields: BulkFields) {
  const matches = (
    ids: number[] | undefined,
    users: GitLabMergeRequestDC['assignees'],
  ) =>
    !ids ||
    (!!users &&
      sameIds(
        ids,
        users.map((user) => Number(user.id)),
      ));
  return (
    (!fields.state_event ||
      mr.state === (fields.state_event === 'close' ? 'closed' : 'opened')) &&
    matches(fields.assignee_ids, mr.assignees) &&
    matches(fields.reviewer_ids, mr.reviewers) &&
    (fields.milestone_id === undefined ||
      (mr.milestone !== undefined &&
        (mr.milestone?.id ?? 0) === fields.milestone_id)) &&
    (!fields.add_labels ||
      fields.add_labels
        .split(',')
        .every((name) => mr.labels?.includes(name))) &&
    (!fields.remove_labels ||
      fields.remove_labels
        .split(',')
        .every((name) => mr.labels && !mr.labels.includes(name)))
  );
}
