import {
  count,
  type Fields,
  memberKey,
  positive,
  sameFields,
} from '../../merge-requests/approval-rules/contracts';
import {
  names,
  type RawRule,
} from '../../merge-requests/approval-rules/normalize';
import type { ResourceKind } from '../management';
import { changed, same } from './contracts';

export interface Branch {
  id: number;
  name: string;
  inherited: boolean;
}
export type BranchMode = 'all' | 'protected' | 'selected';
export interface RuleFields extends Fields {
  any: boolean;
  mode: BranchMode;
  branches: Branch[];
}
export interface ApprovalRule extends RuleFields {
  id: number;
  kind: string;
  editable: boolean;
  knownScope: boolean;
  hidden: boolean;
  inherited: boolean;
  eligible?: number;
}

export function branches(input: unknown): Branch[] {
  if (!Array.isArray(input)) throw changed();
  const ids = new Set<number>();
  return input
    .map((item) => {
      if (
        !positive(item?.id) ||
        ids.has(item.id) ||
        typeof item.name !== 'string' ||
        !item.name.trim() ||
        (item.inherited !== undefined && typeof item.inherited !== 'boolean')
      )
        throw changed();
      ids.add(item.id);
      return {
        id: item.id,
        name: item.name as string,
        inherited: item.inherited === true,
      };
    })
    .sort((a, b) => a.id - b.id);
}

const attributes = new Set([
  'id',
  'name',
  'rule_type',
  'approvals_required',
  'users',
  'groups',
  'eligible_approvers',
  'report_type',
  'contains_hidden_groups',
  'protected_branches',
  'applies_to_all_protected_branches',
  'locked',
  'editable',
  'inherited',
  'source_rule',
  'approval_group_rule_id',
  'approval_policy_rule_id',
]);

export function parseRule(raw: RawRule, kind: ResourceKind): ApprovalRule {
  if (
    !positive(raw?.id) ||
    typeof raw.name !== 'string' ||
    !raw.name.trim() ||
    typeof raw.rule_type !== 'string' ||
    !count(raw.approvals_required)
  )
    throw changed();
  const hidden = raw.contains_hidden_groups !== false;
  const members = hidden
    ? []
    : [...names(raw.users), ...names(raw.groups, 'group')];
  const inherited = !!(
    raw.inherited ||
    raw.source_rule ||
    raw.approval_group_rule_id
  );
  const allProtected = raw.applies_to_all_protected_branches === true;
  const refs =
    !allProtected && Array.isArray(raw.protected_branches)
      ? branches(raw.protected_branches)
      : [];
  const any = raw.rule_type === 'any_approver';
  const complete =
    Array.isArray(raw.users) &&
    Array.isArray(raw.groups) &&
    raw.users.length + raw.groups.length === members.length &&
    Array.isArray(raw.protected_branches) &&
    typeof raw.applies_to_all_protected_branches === 'boolean';
  const editable =
    !hidden &&
    !inherited &&
    complete &&
    Object.keys(raw).every((key) => attributes.has(key)) &&
    (raw.locked === undefined || raw.locked === false) &&
    (raw.inherited === undefined || raw.inherited === false) &&
    (raw.editable === undefined || raw.editable === true) &&
    raw.approval_group_rule_id == null &&
    raw.source_rule == null &&
    raw.report_type == null &&
    raw.approval_policy_rule_id == null &&
    (kind === 'projects' || allProtected) &&
    (any ? members.length === 0 : raw.rule_type === 'regular') &&
    raw.approvals_required <= 100;
  return {
    id: raw.id,
    kind: raw.rule_type,
    name: raw.name,
    required: raw.approvals_required,
    members,
    any,
    hidden,
    inherited,
    editable,
    knownScope:
      allProtected ||
      (raw.applies_to_all_protected_branches === false &&
        Array.isArray(raw.protected_branches)),
    eligible:
      !hidden && Array.isArray(raw.eligible_approvers)
        ? names(raw.eligible_approvers).length
        : undefined,
    mode: allProtected ? 'protected' : refs.length ? 'selected' : 'all',
    branches: refs,
  };
}

export function sameRule(a: RuleFields, b: RuleFields) {
  return (
    a.mode === b.mode &&
    a.any === b.any &&
    sameFields(a, b) &&
    same(a.branches, b.branches)
  );
}

export function validRule(fields: RuleFields, kind: ResourceKind) {
  const { name, required, members, mode, any } = fields;
  if (
    !name.trim() ||
    name !== name.trim() ||
    /[\r\n]/.test(name) ||
    Array.from(name).length > 1024 ||
    !count(required) ||
    required > 100 ||
    !['all', 'protected', 'selected'].includes(mode) ||
    (kind === 'groups' && mode !== 'protected') ||
    (mode === 'selected') !== !!fields.branches.length ||
    typeof any !== 'boolean'
  )
    return false;
  if (any) return members.length === 0;
  return (
    members.length > 0 &&
    members.every(
      (item) =>
        ['user', 'group'].includes(item.kind) &&
        positive(item.id) &&
        !!item.path,
    ) &&
    new Set(members.map(memberKey)).size === members.length &&
    (members.some((item) => item.kind === 'group') ||
      members.length >= required)
  );
}
