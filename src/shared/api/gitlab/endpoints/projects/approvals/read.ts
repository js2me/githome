import {
  fetchGitlabJson,
  GitLabApiError,
  GitLabGraphqlError,
  gitlabGraphql,
} from '../../../client';
import { fetchPaginatedItemsByKey } from '../../../fetch-paginated-items';
import { positive } from '../../merge-requests/approval-rules/contracts';
import type { RawRule } from '../../merge-requests/approval-rules/normalize';
import { listRules } from '../../protection/rules';
import {
  type ApprovalAccess,
  type ApprovalReport,
  type ApprovalScope,
  basePath,
  changed,
  denied,
  groupExperiment,
  resourceKey,
} from './contracts';
import { branches, parseRule } from './rules';
import { parsePolicy } from './settings';

interface License {
  fullPath?: string;
  approvals?: { available?: boolean };
  multiple?: { available?: boolean };
}
interface Permissions {
  currentUser?: { id?: string };
  license?: License;
  subject?: License & {
    id?: string;
    archived?: boolean;
    markedForDeletion?: boolean;
    parent?: { id: string } | null;
    maxAccessLevel?: { integerValue?: number };
    userPermissions?: { edit?: boolean; adminAllResources?: boolean };
  };
}

const license = `
  approvals: licensedFeatureAvailability(feature: MERGE_REQUEST_APPROVERS) { available }
  multiple: licensedFeatureAvailability(feature: MULTIPLE_APPROVAL_RULES) { available }
`;
function query(group: boolean) {
  return `query ApprovalSettingsAccess($path: ID!) {
    currentUser { id }
    subject: ${group ? 'group' : 'project'}(fullPath: $path) {
      id fullPath archived markedForDeletion
      userPermissions { edit: ${group ? 'changeGroup' : 'adminProject'} adminAllResources }
      maxAccessLevel { integerValue }
      ${group ? 'parent { id }' : license}
    }
    ${group ? `license: namespace(fullPath: $path) { fullPath ${license} }` : ''}
  }`;
}

async function readAccess(
  scope: ApprovalScope,
  signal: AbortSignal,
): Promise<ApprovalAccess> {
  const { connection, kind, fullPath, id } = scope;
  const group = kind === 'groups';
  const data = await gitlabGraphql<Permissions>(
    connection,
    query(group),
    { path: fullPath },
    signal,
  ).catch((error) => {
    if (error instanceof GitLabGraphqlError) throw denied();
    throw error;
  });
  signal.throwIfAborted();
  const { subject } = data;
  const actor = data.currentUser?.id;
  const owner = `gid://gitlab/${group ? 'Group' : 'Project'}/${id}`;
  const license = group ? data.license : subject;
  if (
    !actor ||
    !/^gid:\/\/gitlab\/User\/[1-9]\d*$/.test(actor) ||
    !subject ||
    license?.approvals?.available !== true
  )
    throw denied();
  if (
    subject.id !== owner ||
    subject.fullPath !== fullPath ||
    license.fullPath !== fullPath ||
    (group && subject.parent !== null)
  )
    throw changed();
  const admin = subject.userPermissions?.adminAllResources === true;
  const level = subject.maxAccessLevel?.integerValue ?? 0;
  const editable =
    subject.archived === false &&
    subject.markedForDeletion === false &&
    subject.userPermissions?.edit === true &&
    (admin || level === 50 || (!group && level === 40));
  return {
    owner,
    resource: resourceKey(scope),
    actor,
    level,
    admin,
    editable,
    multiple: license.multiple?.available === true,
  };
}

export async function readBranches(scope: ApprovalScope, signal: AbortSignal) {
  if (scope.kind !== 'projects') throw denied();
  return branches(
    await listRules(
      { connection: scope.connection, projectId: scope.id },
      signal,
    ),
  );
}

async function readRules(scope: ApprovalScope, signal: AbortSignal) {
  const ids = new Set<number>();
  const items = await fetchPaginatedItemsByKey<RawRule>(
    (item) => {
      if (!positive(item.id) || ids.has(item.id)) throw changed();
      ids.add(item.id);
      return item.id;
    },
    scope.connection,
    `${basePath(scope)}/approval_rules`,
    {},
    signal,
    undefined,
    'no-store',
  );
  return items
    .map((item) => parseRule(item, scope.kind))
    .sort((a, b) => a.id - b.id);
}

export async function readApprovals(
  scope: ApprovalScope,
  signal: AbortSignal,
): Promise<ApprovalReport> {
  signal.throwIfAborted();
  const path = basePath(scope);
  const access = await readAccess(scope, signal);
  const policy = parsePolicy(
    await fetchGitlabJson(
      scope.connection,
      `${path}/merge_request_approval_setting`,
      {
        signal,
        cache: 'no-store',
      },
    ),
    scope.kind,
  );
  const report: ApprovalReport = { access, policy };
  signal.throwIfAborted();
  // The group rule API is experimental and independent of group settings.
  if (scope.kind === 'groups' && !groupExperiment(scope))
    return { ...report, rulesFailure: 'unavailable' };
  try {
    report.rules = await readRules(scope, signal);
  } catch (error) {
    signal.throwIfAborted();
    report.rulesFailure =
      error instanceof GitLabApiError && [401, 403, 404].includes(error.status)
        ? 'unavailable'
        : 'invalid';
  }
  return report;
}
