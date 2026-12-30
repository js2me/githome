import type {
  GitLabMergeRequestDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import type { MergeRequestPermissions } from '@/shared/api/gitlab/endpoints/merge-requests/metadata/get-metadata';

function knownLevel(project: GitLabProjectDC | undefined) {
  // Prefer GitLab's effective permissions. An installation may omit a role,
  // grant extra capabilities, or expose only the base level of a custom role.
  const grants = [
    project?.permissions?.project_access,
    project?.permissions?.group_access,
  ];
  const levels = grants.flatMap((grant) =>
    typeof grant?.access_level === 'number' ? [grant.access_level] : [],
  );
  const known =
    levels.length > 0 && !grants.some((grant) => grant?.member_role_id);
  return known ? Math.max(...levels) : undefined;
}

export function canCreateMergeRequest(
  project: GitLabProjectDC | null | undefined,
) {
  if (
    !project ||
    project.archived ||
    project.marked_for_deletion_on ||
    project.marked_for_deletion_at ||
    project.merge_requests_enabled === false ||
    project.merge_requests_access_level === 'disabled' ||
    project.repository_access_level === 'disabled'
  )
    return false;
  const level = knownLevel(project);
  return level === undefined || level >= 30;
}

export function requestPermissions(
  project: GitLabProjectDC | undefined,
  mr: GitLabMergeRequestDC,
  userId: number | null,
  permissions?: MergeRequestPermissions,
) {
  const level = knownLevel(project);
  const allowed = (minimum: number) =>
    level === undefined || !!permissions?.isAdministrator || level >= minimum;
  const assigned =
    userId == null ||
    !mr.author?.id ||
    mr.author.id === userId ||
    mr.assignees?.some((user) => user.id === userId);
  const writable =
    !project?.archived &&
    !project?.marked_for_deletion_at &&
    !project?.marked_for_deletion_on;
  const update =
    writable && (permissions?.canUpdate ?? (allowed(30) || !!assigned));
  const manage = writable && (permissions?.canManage ?? allowed(30));
  const source = mr.source_project_id;
  const fork = source != null && source !== (mr.project_id ?? project?.id);
  const pushSource =
    writable &&
    source !== null &&
    (permissions?.canPushSource ?? (fork || allowed(30)));
  const pushCode = writable && (permissions?.canPushCode ?? allowed(30));
  return {
    update,
    manage,
    pushSource,
    resolveConflicts: pushSource && update,
    pushCode,
    revert: pushCode && permissions?.canRevert !== false,
    cherryPick: pushCode && permissions?.canCherryPick !== false,
    uploadFile: writable && permissions?.canUploadFile !== false,
    pipeline:
      writable && (permissions?.canCreatePipeline ?? (fork || allowed(30))),
    time: writable && allowed(15),
    remove: writable && allowed(50),
  };
}
