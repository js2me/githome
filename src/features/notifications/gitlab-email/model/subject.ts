import type {
  GitLabGroupDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import {
  type EmailScope,
  validId,
} from '@/shared/api/gitlab/endpoints/projects/notification-settings/contracts';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';

export type EmailResource = GitLabProjectDC | GitLabGroupDC;
export function emailScope(
  connection: GitLabConnection | undefined | null,
  resource: EmailResource | undefined | null,
): EmailScope | undefined {
  if (
    !connection ||
    (connection.provider && connection.provider !== 'gitlab') ||
    !resource ||
    !validId(resource.id) ||
    resource.marked_for_deletion_at ||
    resource.marked_for_deletion_on
  )
    return;
  const project = 'path_with_namespace' in resource;
  const fullPath = project ? resource.path_with_namespace : resource.full_path;
  if (
    !fullPath ||
    fullPath.split('/').some((part) => !part || part === '.' || part === '..')
  )
    return;
  return {
    connection,
    kind: project ? 'projects' : 'groups',
    id: resource.id,
    fullPath,
    personal: project && resource.namespace?.kind === 'user',
    muted:
      ('emails_enabled' in resource && resource.emails_enabled === false) ||
      ('emails_disabled' in resource && resource.emails_disabled === true),
  };
}
