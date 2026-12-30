import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { ResourceKind } from '../management';
export interface PlanningScope {
  connection: GitLabConnection;
  kind: ResourceKind;
  id: number;
  fullPath: string;
}
export interface Parent {
  id: number;
  fullPath: string;
  promote: boolean;
}
export interface PlanningAccess {
  key: string;
  actor: string;
  level: number;
  admin: boolean;
  create: boolean;
  manage: boolean;
  parent?: Parent;
}
export function parentScope(
  scope: PlanningScope,
  parent: Parent,
): PlanningScope {
  return {
    kind: 'groups',
    connection: scope.connection,
    id: parent.id,
    fullPath: parent.fullPath,
  };
}
export function keyFor(
  scope: PlanningScope,
  resource: 'labels' | 'milestones' | 'badges',
) {
  const { connection } = scope;
  return JSON.stringify([
    connection.id,
    connection.gitlabUrl,
    connection.credentialsRevision,
    scope.kind,
    scope.id,
    scope.fullPath,
    resource,
  ]);
}
