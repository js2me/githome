import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { positive } from '../../merge-requests/approval-rules/contracts';
import type { ResourceKind } from '../management';
import type { ApprovalRule, RuleFields } from './rules';
import type { ApprovalPolicy, PolicyPatch } from './settings';

export interface ApprovalScope {
  connection: GitLabConnection;
  kind: ResourceKind;
  id: number;
  fullPath: string;
}
export interface ApprovalAccess {
  owner: string;
  resource: string;
  actor: string;
  level: number;
  admin: boolean;
  editable: boolean;
  multiple: boolean;
}
export interface ApprovalReport {
  access: ApprovalAccess;
  policy: ApprovalPolicy;
  rules?: ApprovalRule[];
  rulesFailure?: 'unavailable' | 'invalid';
}
export type ApprovalChange =
  | { type: 'settings'; patch: PolicyPatch; confirmed: boolean }
  | { type: 'create'; fields: RuleFields; confirmed: boolean }
  | { type: 'edit'; id: number; fields: RuleFields; confirmed: boolean }
  | { type: 'delete'; id: number; confirmation: string };

export const changed = () => new LocalizedError('approvalDefaults.changed');
export const denied = () => new LocalizedError('approvalDefaults.denied');
export const uncertain = () => new LocalizedError('approvalDefaults.uncertain');
export const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

export function basePath(scope: ApprovalScope) {
  const { kind, connection, id, fullPath } = scope;
  if (
    (connection.provider && connection.provider !== 'gitlab') ||
    !positive(id) ||
    !fullPath ||
    !['projects', 'groups'].includes(kind) ||
    (kind === 'groups' && fullPath.includes('/'))
  )
    throw denied();
  return `/${kind}/${id}`;
}

export function resourceKey(scope: ApprovalScope) {
  const { connection, fullPath } = scope;
  return JSON.stringify([
    connection.gitlabUrl,
    connection.id,
    connection.credentialsRevision,
    basePath(scope),
    fullPath,
  ]);
}

export function groupExperiment(scope: ApprovalScope) {
  if (scope.kind !== 'groups') return false;
  const host = new URL(scope.connection.gitlabUrl).hostname
    .toLowerCase()
    .replace(/\.$/, '');
  return !['gitlab.com', 'gitlab-dedicated.com'].some(
    (domain) => host === domain || host.endsWith(`.${domain}`),
  );
}

// GitLab locks the approval rule list for non-admins when the instance
// disables overrides. A group-level restriction only locks MR overrides.
export function mayEditRules(report: ApprovalReport) {
  const { access, policy, rules } = report;
  const override = policy.allow_overrides_to_approver_list_per_merge_request;
  return !!(
    access.editable &&
    access.multiple &&
    rules &&
    (override.lock == null ||
      override.lock === 'group' ||
      (override.lock === 'instance' && access.admin))
  );
}
