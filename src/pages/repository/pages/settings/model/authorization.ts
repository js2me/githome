import type { GitLabProjectDC } from '@/shared/api/gitlab/data-contracts';
import { getCurrentUserId } from '@/shared/api/gitlab/endpoints/get-current-user';
import { projectAccess } from '@/shared/api/gitlab/endpoints/members/access-requests';
import {
  directGroupMember,
  type ProtectionFeatures,
} from '@/shared/api/gitlab/endpoints/protection/options';
import type {
  Access,
  Rule,
  Scope,
} from '@/shared/api/gitlab/endpoints/protection/rules';
import { accessKey } from '@/shared/lib/gitlab/protection/rules';

export function canManage(project?: GitLabProjectDC) {
  return (
    !!project &&
    !project.archived &&
    !project.marked_for_deletion_at &&
    !project.marked_for_deletion_on &&
    project.repository_access_level !== 'disabled' &&
    projectAccess(project) >= 40
  );
}

export function editableFeatures(
  license: ProtectionFeatures,
  rules: Rule[],
  original?: Rule,
) {
  const reported = original ? [original] : rules;
  return {
    // Community Edition can silently ignore member grants on creation and
    // substitute its default Maintainer access. Require a server signal.
    members:
      license.members ??
      rules.some(
        (r) =>
          r.inherited === true ||
          r.code_owner_approval_required === true ||
          [
            ...r.merge_access_levels,
            ...r.push_access_levels,
            ...(r.unprotect_access_levels ?? []),
          ].some((a) => a.user_id || a.group_id || a.member_role_id),
      ),
    owners:
      license.owners !== false &&
      ((!original && license.owners === true) ||
        reported.some(
          (r) => typeof r.code_owner_approval_required === 'boolean',
        )),
    unprotect:
      license.unprotect !== false &&
      ((!original && license.unprotect === true) ||
        reported.some((r) => Array.isArray(r.unprotect_access_levels))),
  };
}

export function emptyRule(features: ProtectionFeatures): Rule {
  return {
    name: '',
    merge_access_levels: [{ access_level: 0 }],
    push_access_levels: [{ access_level: 0 }],
    allow_force_push: false,
    ...(features.owners ? { code_owner_approval_required: false } : {}),
    ...(features.unprotect
      ? { unprotect_access_levels: [{ access_level: 40 }] }
      : {}),
  };
}

export async function canUnprotect(
  scope: Scope,
  project: GitLabProjectDC,
  levels: Access[] | undefined,
  signal: AbortSignal,
) {
  if (!canManage(project)) return false;
  // An empty list is GitLab's implicit Maintainer / Owner policy, not No one.
  if (!levels?.length) return true;
  const level = projectAccess(project);
  const customRoles = [
    project.permissions?.project_access?.member_role_id,
    project.permissions?.group_access?.member_role_id,
  ];
  if (
    levels.some(
      (a) =>
        (a.member_role_id && customRoles.includes(a.member_role_id)) ||
        (accessKey(a).startsWith('role-') &&
          !!a.access_level &&
          level >= a.access_level),
    )
  )
    return true;
  const actor = await getCurrentUserId(scope.connection, signal);
  if (!actor) return false;
  if (levels.some((a) => a.user_id === actor)) return true;
  for (const grant of levels) {
    if (
      grant.group_id &&
      (await directGroupMember(scope, grant.group_id, actor, signal))
    )
      return true;
  }
  return false;
}
