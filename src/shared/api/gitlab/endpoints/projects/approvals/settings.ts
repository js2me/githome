import type { ResourceKind } from '../management';
import { changed, denied } from './contracts';

export const switches = [
  'allow_author_approval',
  'allow_committer_approval',
  'allow_overrides_to_approver_list_per_merge_request',
  'require_reauthentication_to_approve',
] as const;
export const policyKeys = [
  ...switches,
  'retain_approvals_on_push',
  'selective_code_owner_removals',
] as const;
export type PolicyKey = (typeof policyKeys)[number];
export type PolicyPatch = Partial<Record<PolicyKey, boolean>>;
export type Lock = 'instance' | 'group' | 'policy' | 'unknown';
export type PolicySetting = { value?: boolean; lock?: Lock };
export type ApprovalPolicy = Record<PolicyKey, PolicySetting>;
export type ResetMode = 'all' | 'keep' | 'owners';
const retain = 'retain_approvals_on_push';
const selective = 'selective_code_owner_removals';
const auth = 'require_reauthentication_to_approve';
const fields = ['value', 'locked', 'inherited_from', 'enforced_by_policy'];

function setting(raw: unknown): PolicySetting {
  if (!raw || typeof raw !== 'object') return { lock: 'unknown' };
  const data = raw as Record<string, unknown>;
  if (typeof data.value !== 'boolean') return { lock: 'unknown' };
  const {
    value,
    locked,
    inherited_from: source,
    enforced_by_policy: enforced,
  } = data;
  if (enforced === true) return { value, lock: 'policy' };
  if (source === 'instance' || source === 'group')
    return { value, lock: source };
  if (
    locked !== false ||
    source !== null ||
    (enforced !== undefined && enforced !== false) ||
    Object.keys(data).some((key) => !fields.includes(key))
  )
    return { value, lock: 'unknown' };
  return { value };
}

export function parsePolicy(
  input: unknown,
  kind: ResourceKind,
): ApprovalPolicy {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw denied();
  const data = input as Record<string, unknown>;
  const result = Object.fromEntries(
    policyKeys.map((key) => [key, setting(data[key])]),
  ) as ApprovalPolicy;
  // GitLab 19.7 mirrors the reauthentication setting to this deprecated
  // field on write. Never override an inconsistent or inherited old value.
  if ('require_password_to_approve' in data) {
    const previous = setting(data.require_password_to_approve);
    const current = result[auth];
    if (previous.lock !== current.lock || previous.value !== current.value)
      result[auth] = {
        value: current.value,
        lock: current.lock ?? previous.lock ?? 'unknown',
      };
  }
  if (kind === 'groups') {
    // The group service explicitly drops selective_code_owner_removals.
    result[selective] = { value: false, lock: 'unknown' };
  } else if (
    result[retain].value === false &&
    result[selective].value === true
  ) {
    result[retain].lock ??= 'unknown';
    result[selective].lock ??= 'unknown';
  }
  if (!policyKeys.some((key) => key !== selective && result[key].value != null))
    throw denied();
  return result;
}

export function resetMode(
  policy: ApprovalPolicy,
  patch: PolicyPatch = {},
): ResetMode | undefined {
  const keep = patch[retain] ?? policy[retain].value;
  const owners = patch[selective] ?? policy[selective].value;
  if (keep == null || owners == null || (!keep && owners)) return;
  return !keep ? 'all' : owners ? 'owners' : 'keep';
}

export function resetPatch(
  policy: ApprovalPolicy,
  mode: ResetMode,
): PolicyPatch | undefined {
  if (!resetMode(policy)) return;
  const next: PolicyPatch = {};
  for (const key of [retain, selective] as const) {
    const value = key === retain ? mode !== 'all' : mode === 'owners';
    if (value !== policy[key].value) {
      if (policy[key].lock) return;
      next[key] = value;
    }
  }
  return next;
}

export function validatePatch(policy: ApprovalPolicy, patch: PolicyPatch) {
  const keys = Object.keys(patch) as PolicyKey[];
  if (!keys.length) throw changed();
  for (const key of keys) {
    if (
      !policyKeys.includes(key) ||
      typeof patch[key] !== 'boolean' ||
      policy[key].lock ||
      policy[key].value == null ||
      patch[key] === policy[key].value
    )
      throw denied();
  }
  if ((retain in patch || selective in patch) && !resetMode(policy, patch))
    throw denied();
}

export function expectedPolicy(policy: ApprovalPolicy, patch: PolicyPatch) {
  const next = { ...policy };
  for (const key of policyKeys)
    if (patch[key] !== undefined)
      next[key] = { ...policy[key], value: patch[key] };
  return next;
}
