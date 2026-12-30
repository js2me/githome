import {
  type Approver,
  changed,
  count,
  memberKey,
  positive,
  type Rule,
} from './contracts';

export interface RawMember {
  id: number;
  name: string;
  username?: string;
  full_path?: string;
  access_level?: number;
  state?: string;
  locked?: boolean;
}
export interface RawRule {
  id: number;
  name: string;
  rule_type: string;
  approvals_required: number;
  approved?: boolean;
  users?: RawMember[];
  groups?: RawMember[];
  eligible_approvers?: RawMember[];
  approved_by?: RawMember[];
  source_rule?: { approvals_required: number } | null;
  overridden?: boolean;
  contains_hidden_groups?: boolean;
  section?: string | null;
  report_type?: string | null;
  code_owner?: boolean;
  inherited?: boolean;
  protected?: boolean;
  locked?: boolean;
  editable?: boolean;
  approval_project_rule_id?: number | null;
  approval_policy_rule_id?: number | null;
  approval_group_rule_id?: number | null;
  protected_branches?: unknown[];
  applies_to_all_protected_branches?: boolean;
  external?: boolean;
}
export function member(
  input: RawMember,
  kind: Approver['kind'],
): Approver | undefined {
  if (!positive(input?.id) || typeof input.name !== 'string') return;
  const path = kind === 'user' ? input.username : input.full_path;
  if (typeof path !== 'string' || !path.trim()) return;
  return { id: input.id, name: input.name, path, kind };
}
export function names(
  list: RawMember[] | undefined,
  kind: Approver['kind'] = 'user',
) {
  if (!Array.isArray(list)) return [];
  const members = new Map<string, Approver>();
  for (const raw of list) {
    const item = member(raw, kind);
    if (item) members.set(memberKey(item), item);
  }
  return [...members.values()].sort((a, b) => a.id - b.id);
}
function ordinary(raw: RawRule) {
  return (
    raw.rule_type === 'regular' &&
    raw.source_rule === null &&
    raw.overridden === false &&
    raw.contains_hidden_groups === false &&
    raw.report_type == null &&
    raw.section == null &&
    !raw.code_owner &&
    !raw.inherited &&
    !raw.protected &&
    !raw.locked &&
    raw.editable !== false &&
    raw.approval_project_rule_id == null &&
    raw.approval_policy_rule_id == null &&
    raw.approval_group_rule_id == null &&
    !raw.protected_branches?.length &&
    !raw.applies_to_all_protected_branches &&
    !raw.external
  );
}
export function normalize(raw: RawRule, overwritten: boolean): Rule {
  if (
    !positive(raw?.id) ||
    typeof raw.name !== 'string' ||
    !raw.name.trim() ||
    typeof raw.rule_type !== 'string' ||
    !count(raw.approvals_required)
  )
    throw changed();
  // Avoid attributing people to a private group, even if a partial response
  // includes eligible users. Public MR approvals are shown separately.
  const hidden = raw.contains_hidden_groups !== false;
  const members = hidden
    ? []
    : [...names(raw.users), ...names(raw.groups, 'group')];
  const managed =
    raw.rule_type === 'regular' || raw.rule_type === 'any_approver';
  const inherited =
    !overwritten ||
    !!raw.source_rule ||
    !!raw.inherited ||
    raw.overridden === true ||
    positive(raw.approval_group_rule_id) ||
    positive(raw.approval_project_rule_id);
  return {
    id: raw.id,
    name: raw.name,
    kind: raw.rule_type,
    required: raw.approvals_required,
    origin: !managed ? 'system' : inherited ? 'project' : 'local',
    approved: typeof raw.approved === 'boolean' ? raw.approved : undefined,
    count: Array.isArray(raw.approved_by) ? raw.approved_by.length : 0,
    projectMinimum: count(raw.source_rule?.approvals_required)
      ? raw.source_rule.approvals_required
      : undefined,
    members,
    hidden,
    eligible: hidden ? [] : names(raw.eligible_approvers),
    by: hidden ? [] : names(raw.approved_by),
    invalid: false,
    section: typeof raw.section === 'string' ? raw.section : undefined,
    // PUT replaces the complete direct membership list. Never send the
    // expanded eligible list, a hidden list, or a partially decoded list.
    editable:
      overwritten &&
      ordinary(raw) &&
      Array.isArray(raw.users) &&
      Array.isArray(raw.groups) &&
      raw.users.length + raw.groups.length === members.length,
  };
}
