import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabGraphql } from '../../../client';
import { positive } from '../../merge-requests/approval-rules/contracts';
import {
  keyFor,
  type Parent,
  type PlanningAccess,
  type PlanningScope,
} from './scope';

interface Subject {
  id?: string;
  fullPath?: string;
  archived?: boolean;
  markedForDeletion?: boolean;
  maxAccessLevel?: { integerValue?: number };
  userPermissions?: {
    read?: boolean;
    adminAllResources?: boolean;
    createLabel?: boolean;
  };
}
interface Identity {
  currentUser?: { id?: string };
  subject?: Subject & { owner?: Subject };
  grants?: {
    fullPath?: string;
    userPermissions?: { createLabel?: boolean; adminLabel?: boolean };
  };
}
const identity =
  'id fullPath archived markedForDeletion maxAccessLevel{integerValue}';
function query(group: boolean, labels: boolean) {
  const operation = labels ? 'LabelsAccess' : 'MilestonesAccess';
  return `query ${operation}($path:ID!${!labels || group ? '' : ', $parent:ID!'}){
  currentUser{id}
  subject:${group ? 'group' : 'project'}(fullPath:$path) {
   ${identity}
   userPermissions { read:${group ? 'readGroup' : labels ? 'readProject createLabel' : 'readProject'} adminAllResources }
   owner:${group ? 'parent' : 'group'} { ${identity} userPermissions { read:readGroup adminAllResources } }
  }
  ${labels ? `grants:namespace(fullPath:${group ? '$path' : '$parent'}) {fullPath userPermissions{createLabel adminLabel}}` : ''}
 }`;
}
function active(subject: Subject) {
  return (
    subject.archived === false &&
    subject.markedForDeletion === false &&
    subject.userPermissions?.read === true
  );
}
function planner(subject: Subject) {
  return (
    subject.userPermissions?.adminAllResources === true ||
    [15, 20, 30, 40, 50].includes(subject.maxAccessLevel?.integerValue ?? 0)
  );
}
function readParent(
  data: Identity,
  path: string,
  project: boolean,
  labels: boolean,
  changed: () => LocalizedError,
): Parent | undefined {
  const owner = data.subject?.owner;
  if (!owner || !active(owner)) return;
  const id = Number(
    owner.id?.match(/^gid:\/\/gitlab\/Group\/([1-9]\d*)$/)?.[1],
  );
  if (!positive(id) || !path || owner.fullPath !== path) throw changed();
  return {
    id,
    fullPath: path,
    promote:
      project &&
      planner(owner) &&
      (!labels ||
        (data.grants?.fullPath === path &&
          data.grants.userPermissions?.createLabel === true &&
          data.grants.userPermissions.adminLabel === true)),
  };
}
export async function readAccess(
  scope: PlanningScope,
  resource: 'labels' | 'milestones',
  signal: AbortSignal,
): Promise<PlanningAccess> {
  const labels = resource === 'labels';
  const denied = () =>
    new LocalizedError(labels ? 'resourceLabels.denied' : 'milestones.denied');
  const changed = () =>
    new LocalizedError(
      labels ? 'resourceLabels.changed' : 'milestones.changed',
    );
  if (
    !positive(scope.id) ||
    !scope.fullPath ||
    !['groups', 'projects'].includes(scope.kind) ||
    (scope.connection.provider && scope.connection.provider !== 'gitlab')
  )
    throw denied();
  const group = scope.kind === 'groups';
  const path = scope.fullPath;
  const parent = path.split('/').slice(0, -1).join('/');
  const key = keyFor(scope, resource);
  const data = await gitlabGraphql<Identity>(
    scope.connection,
    query(group, labels),
    !labels || group ? { path } : { path, parent },
    signal,
  );
  const actor = data?.currentUser?.id;
  const subject = data?.subject;
  if (
    !actor ||
    !/^gid:\/\/gitlab\/User\/[1-9]\d*$/.test(actor) ||
    !subject ||
    !active(subject)
  )
    throw denied();
  if (
    subject.id !== `gid://gitlab/${group ? 'Group' : 'Project'}/${scope.id}` ||
    subject.fullPath !== path
  )
    throw changed();
  const grants =
    data.grants?.fullPath === path ? data.grants.userPermissions : undefined;
  const create =
    planner(subject) &&
    (!labels ||
      (group ? grants : subject.userPermissions)?.createLabel === true);
  return {
    key,
    actor,
    level: subject.maxAccessLevel?.integerValue ?? 0,
    admin: subject.userPermissions?.adminAllResources === true,
    create,
    manage:
      labels && group
        ? planner(subject) && grants?.adminLabel === true
        : create,
    parent: readParent(data, parent, !group, labels, changed),
  };
}
