import { fetchGitlabJson, gitlabGraphql } from '../../../client';
import { fetchPaginatedItems } from '../../../fetch-paginated-items';
import { projectAccess } from '../../members/access-requests';
import { getProject } from '../../projects/get-project';
import {
  type Access,
  changed,
  denied,
  endpoints,
  type Management,
  positive,
  type Report,
  type Rule,
  type Scope,
  sameFields,
} from './contracts';
import { normalize, type RawRule } from './normalize';
import { mayManage, readReport } from './report';

interface Permission {
  currentUser?: { id: string };
  project?: {
    id: string;
    fullPath: string;
    userPermissions?: { adminAllResources?: boolean };
    mergeRequest?: {
      id: string;
      diffHeadSha?: string;
      sourceBranch?: string;
      targetBranch?: string;
      userPermissions?: { updateMergeRequest?: boolean };
      author?: { id: string };
      assignees?: { nodes: { id: string }[] };
    };
  };
}
interface Configuration {
  disable_overriding_approvers_per_merge_request: boolean;
  merge_requests_author_approval: boolean;
  merge_requests_disable_committers_approval: boolean;
}
const permissions = `query ApprovalRulePermission($path: ID!, $iid: String!) {
  currentUser { id }
  project(fullPath:$path) {
    id fullPath userPermissions { adminAllResources }
    mergeRequest(iid:$iid) {
      id diffHeadSha sourceBranch targetBranch
      author { id }
      assignees(first:100) { nodes { id } }
      userPermissions { updateMergeRequest }
    }
  }
}`;

function userId(id: string | undefined) {
  const value = id && /^gid:\/\/gitlab\/User\/([1-9]\d*)$/.exec(id);
  return value && positive(Number(value[1])) ? Number(value[1]) : undefined;
}

async function authorize(scope: Scope, signal: AbortSignal) {
  const paths = endpoints(scope);
  const { connection, projectId, projectPath } = scope;
  const [project, data, settings] = await Promise.all([
    getProject(connection, projectId, signal, 'no-store'),
    gitlabGraphql<Permission>(
      connection,
      permissions,
      { path: projectPath, iid: String(scope.iid) },
      signal,
    ),
    // Project#disable_overriding_approvers_per_merge_request? includes the
    // effective root-group configuration AND security policy restrictions.
    fetchGitlabJson<Configuration>(connection, `${paths.project}/approvals`, {
      signal,
      cache: 'no-store',
    }),
  ]);
  const actor = data?.currentUser?.id;
  const current = data?.project;
  const mr = current?.mergeRequest;
  if (!actor || !userId(actor) || !mr || !current) throw denied();
  if (
    project?.id !== projectId ||
    project.path_with_namespace !== projectPath ||
    current.id !== `gid://gitlab/Project/${projectId}` ||
    current.fullPath !== projectPath ||
    (mr.id !== `gid://gitlab/MergeRequest/${scope.id}` &&
      mr.id !== String(scope.id)) ||
    mr.diffHeadSha !== scope.sha ||
    mr.sourceBranch !== scope.source ||
    mr.targetBranch !== scope.target
  )
    throw changed();

  const admin = current.userPermissions?.adminAllResources === true;
  const author = userId(mr.author?.id);
  const assigned =
    mr.author?.id === actor ||
    mr.assignees?.nodes?.some((user) => user?.id === actor);
  const level = projectAccess(project);
  if (
    !Number.isSafeInteger(level) ||
    (!admin && ![40, 50].includes(level) && !(level === 30 && assigned)) ||
    mr.userPermissions?.updateMergeRequest !== true ||
    settings?.disable_overriding_approvers_per_merge_request !== false ||
    project.archived ||
    project.marked_for_deletion_at ||
    project.marked_for_deletion_on ||
    project.merge_requests_enabled === false ||
    project.merge_requests_access_level === 'disabled' ||
    project.repository_access_level === 'disabled'
  )
    throw denied();

  return {
    actor,
    author,
    level,
    admin,
    allowAuthor: settings.merge_requests_author_approval === true,
    restrictCommitters:
      settings.merge_requests_disable_committers_approval !== false,
  };
}

function completeList(report: Report, records: Map<number, Rule>) {
  const custom = (rule: Rule) =>
    rule.kind === 'regular' || rule.kind === 'any_approver';
  if (!report.overwritten) return ![...records.values()].some(custom);
  const active = report.rules.filter(custom);
  return (
    active.length > 0 &&
    active.every((rule) => {
      const item = records.get(rule.id);
      return (
        item &&
        item.kind === rule.kind &&
        item.origin === rule.origin &&
        item.hidden === rule.hidden &&
        sameFields(rule, item)
      );
    })
  );
}

export async function manageRules(
  scope: Scope,
  initial: Report,
  signal: AbortSignal,
): Promise<Management> {
  signal.throwIfAborted();
  if (!mayManage(initial)) throw denied();
  const raw = await fetchPaginatedItems<RawRule>(
    scope.connection,
    endpoints(scope).rules,
    {},
    signal,
    undefined,
    'no-store',
  );
  const [access, report] = await Promise.all([
    authorize(scope, signal),
    readReport(scope, signal),
  ]);
  signal.throwIfAborted();
  if (!mayManage(report)) throw denied();
  if (JSON.stringify(initial) !== JSON.stringify(report)) throw changed();
  const records = new Map(
    raw.map((item) => [item.id, normalize(item, report.overwritten)]),
  );
  const unique = new Set<number>();
  const duplicate = new Set<number>();
  for (const { id } of report.rules) {
    if (unique.has(id)) duplicate.add(id);
    unique.add(id);
  }
  const editable = report.rules
    .filter((rule) => {
      if (!rule.editable) return false;
      const record = records.get(rule.id);
      return (
        record?.editable && sameFields(rule, record) && !duplicate.has(rule.id)
      );
    })
    .map((rule) => rule.id);
  const verified: Access = {
    ...access,
    editable,
    add: report.multiple && !duplicate.size && completeList(report, records),
  };
  return { report, access: verified };
}
