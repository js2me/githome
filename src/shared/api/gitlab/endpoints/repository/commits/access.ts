import type { RepositoryBranch } from '@/shared/lib/repository-files/contracts';
import type { GitLabProjectDC } from '../../../data-contracts';

export function repositoryAccess(
  project: Pick<
    GitLabProjectDC,
    | 'permissions'
    | 'archived'
    | 'marked_for_deletion_on'
    | 'marked_for_deletion_at'
    | 'repository_access_level'
  >,
  branches: readonly RepositoryBranch[],
) {
  if (
    project.archived ||
    project.marked_for_deletion_on ||
    project.marked_for_deletion_at ||
    project.repository_access_level === 'disabled'
  )
    return { write: false, protect: false };
  const grants = [
    project.permissions?.project_access,
    project.permissions?.group_access,
  ];
  const levels = grants.flatMap((grant) =>
    typeof grant?.access_level === 'number' ? [grant.access_level] : [],
  );
  // Custom grants can extend the base level. Leave unknown rights to GitLab.
  const unknown =
    !levels.length || grants.some((grant) => grant?.member_role_id);
  return {
    write:
      unknown ||
      Math.max(...levels) >= 30 ||
      branches.some((branch) => branch.can_push === true),
    protect: unknown || Math.max(...levels) >= 40,
  };
}
