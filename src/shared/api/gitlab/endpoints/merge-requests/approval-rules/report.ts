import { fetchGitlabJson, GitLabApiError } from '../../../client';
import {
  changed,
  count,
  endpoints,
  type Report,
  type Scope,
} from './contracts';
import { names, normalize, type RawMember, type RawRule } from './normalize';

interface State {
  approval_rules_overwritten: boolean;
  rules: RawRule[];
}
interface Summary {
  id?: number;
  project_id?: number;
  iid?: number;
  state?: string;
  approved?: boolean;
  approvals_required?: number;
  approvals_left?: number;
  merge_request_approvers_available?: boolean;
  multiple_approval_rules_available?: boolean;
  approved_by?: { user: RawMember }[];
  invalid_approvers_rules?: Pick<RawRule, 'id' | 'rule_type' | 'name'>[];
}
async function optional<T>(scope: Scope, path: string, signal: AbortSignal) {
  try {
    return await fetchGitlabJson<T>(scope.connection, path, {
      signal,
      cache: 'no-store',
    });
  } catch (error) {
    if (error instanceof GitLabApiError && [403, 404].includes(error.status))
      return;
    throw error;
  }
}

export async function readReport(
  scope: Scope,
  signal: AbortSignal,
): Promise<Report> {
  const paths = endpoints(scope);
  signal.throwIfAborted();
  const [state, summary] = await Promise.all([
    optional<State>(scope, paths.state, signal),
    optional<Summary>(scope, paths.approvals, signal),
  ]);
  signal.throwIfAborted();
  if (
    (state && !Array.isArray(state.rules)) ||
    (summary?.id != null && summary.id !== scope.id) ||
    (summary?.project_id != null && summary.project_id !== scope.projectId) ||
    (summary?.iid != null && summary.iid !== scope.iid)
  )
    throw changed();
  const overwritten = state?.approval_rules_overwritten === true;
  const rules = (state?.rules ?? []).map((item) => {
    const rule = normalize(item, overwritten);
    if (Array.isArray(summary?.invalid_approvers_rules))
      rule.invalid = summary.invalid_approvers_rules.some(
        (item) =>
          item.id === rule.id &&
          item.name === rule.name &&
          item.rule_type === rule.kind,
      );
    return rule;
  });
  return {
    rules,
    overwritten,
    available: !!state,
    verified:
      typeof state?.approval_rules_overwritten === 'boolean' &&
      summary?.id === scope.id &&
      summary.iid === scope.iid &&
      summary.project_id === scope.projectId &&
      summary.state === 'opened' &&
      [40, 64].includes(scope.sha?.length ?? 0) &&
      /^[a-f0-9]+$/.test(scope.sha ?? ''),
    licensed: summary?.merge_request_approvers_available === true,
    multiple: summary?.multiple_approval_rules_available === true,
    approved:
      typeof summary?.approved === 'boolean' ? summary.approved : undefined,
    left: count(summary?.approvals_left) ? summary.approvals_left : undefined,
    required: count(summary?.approvals_required)
      ? summary.approvals_required
      : undefined,
    approvedBy: Array.isArray(summary?.approved_by)
      ? names(summary.approved_by.map((item) => item?.user))
      : [],
  };
}

// Without MR copies, adding a first regular rule can replace every active
// project rule. A single-rule license can even remove the any-approver rule.
export function hasDefaults(report: Report) {
  return (
    !report.overwritten &&
    report.rules.some((rule) => rule.origin === 'project')
  );
}
export function mayManage(report: Report) {
  return (
    report.available &&
    report.licensed &&
    report.verified &&
    !hasDefaults(report) &&
    (report.multiple || report.rules.some((rule) => rule.editable))
  );
}
