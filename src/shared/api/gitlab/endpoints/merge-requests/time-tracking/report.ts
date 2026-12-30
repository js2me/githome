import { GitLabGraphqlError, gitlabGraphql } from '../../../client';
import type { GitLabProjectDC } from '../../../data-contracts';
import { getCurrentUserId } from '../../get-current-user';
import { getProject } from '../../projects/get-project';
import { getMergeRequestDetail } from '../get-merge-request-detail';
import { writable } from '../reports/scope';
import {
  compatible,
  globalId,
  invalid,
  positive,
  stale,
  type TimeEntry,
  type TimeReport,
  type TimeScope,
  timePath,
  timeStats,
} from './contracts';

interface Node {
  id: string;
  spentAt: string | null;
  timeSpent: number;
  summary?: string | null;
  user?: { id: string; username: string; name: string };
  userPermissions?: { deleteTimelog?: boolean; adminTimelog?: boolean };
}
interface Payload {
  currentUser?: { id: string };
  project?: {
    id: string;
    archived?: boolean;
    mergeRequest?: {
      id: string;
      iid: string;
      updatedAt: string;
      userPermissions?: { adminMergeRequest?: boolean };
      timeEstimate: number;
      totalTimeSpent: number;
      humanTimeEstimate: string | null;
      humanTotalTimeSpent: string | null;
      timelogs?: {
        nodes: Node[];
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
      };
    };
  };
}

async function graph(
  scope: TimeScope,
  after: string | null,
  signal: AbortSignal,
) {
  const load = (legacy: boolean) =>
    gitlabGraphql<Payload>(
      scope.connection,
      `query MrTimeReport($path: ID!, $iid: String!, $after: String) {
      currentUser { id }
      project(fullPath:$path) {
        id archived
        mergeRequest(iid:$iid) {
          id iid updatedAt timeEstimate totalTimeSpent humanTimeEstimate humanTotalTimeSpent
          userPermissions { adminMergeRequest }
          timelogs(first:50, after:$after) {
            nodes { id timeSpent summary spentAt user { id name username }
              userPermissions { ${legacy ? 'adminTimelog' : 'deleteTimelog'} }
            }
            pageInfo { hasNextPage endCursor }
          }
        }
      }
    }`,
      { path: scope.path, iid: String(scope.iid), after },
      signal,
    );
  const unsupported = (error: unknown) =>
    error instanceof GitLabGraphqlError &&
    error.errors.length &&
    error.errors.every((item) => item.extensions?.code === 'undefinedField');
  try {
    return await load(false);
  } catch (error) {
    signal.throwIfAborted();
    if (!unsupported(error)) throw error;
    try {
      return await load(true);
    } catch (legacyError) {
      signal.throwIfAborted();
      if (!unsupported(legacyError) || after) throw legacyError;
      // Servers without timelog fields still expose the basic REST operations.
      return;
    }
  }
}

function entry(
  node: Node,
  after: string | null,
  available: boolean,
): TimeEntry {
  if (
    !node ||
    !Number.isSafeInteger(node.timeSpent) ||
    !node.timeSpent ||
    (node.summary != null && typeof node.summary !== 'string') ||
    (node.spentAt !== null &&
      (typeof node.spentAt !== 'string' ||
        !Number.isFinite(Date.parse(node.spentAt)))) ||
    !node.user ||
    typeof node.user.username !== 'string' ||
    !node.user.username.trim() ||
    typeof node.user.name !== 'string'
  )
    throw invalid();
  const permissions = node.userPermissions;
  return {
    id: globalId('Timelog', node.id),
    seconds: node.timeSpent,
    summary: node.summary ?? '',
    spentAt: node.spentAt,
    user: {
      id: globalId('User', node.user.id),
      name: node.user.name,
      username: node.user.username,
    },
    canDelete:
      available &&
      (permissions?.deleteTimelog ?? permissions?.adminTimelog) === true,
    after,
  };
}

function access(project: GitLabProjectDC, admin?: boolean) {
  const grants = [
    project.permissions?.group_access,
    project.permissions?.project_access,
  ];
  const levels = grants.flatMap((value) =>
    typeof value?.access_level === 'number' ? [value.access_level] : [],
  );
  const known =
    levels.length > 0 && !grants.some((value) => value?.member_role_id);
  const level = Math.max(...levels);
  // GitLab grants timelog creation to Planners and Reporters, while editing
  // estimates and the REST reset endpoints require admin_merge_request.
  const canManage = writable(project) && (admin ?? (!known || level >= 30));
  return {
    canManage,
    canLog: writable(project) && (canManage || !known || level >= 15),
  };
}

export async function readTime(
  scope: TimeScope,
  signal: AbortSignal,
  after: string | null = null,
): Promise<TimeReport> {
  timePath(scope);
  signal.throwIfAborted();
  const [project, data] = await Promise.all([
    getProject(scope.connection, scope.projectId, signal, 'no-store'),
    graph(scope, after, signal),
  ]);
  signal.throwIfAborted();
  if (
    project.id !== scope.projectId ||
    project.path_with_namespace !== scope.path
  )
    throw stale();
  if (!data) {
    const [mr, actor] = await Promise.all([
      getMergeRequestDetail(
        scope.connection,
        scope.projectId,
        scope.iid,
        signal,
      ),
      getCurrentUserId(scope.connection, signal),
    ]);
    signal.throwIfAborted();
    if (
      !positive(actor) ||
      (scope.userId != null && actor !== scope.userId) ||
      mr.id !== scope.requestId ||
      mr.iid !== scope.iid ||
      mr.project_id !== scope.projectId ||
      !Number.isFinite(Date.parse(mr.updated_at))
    )
      throw stale();
    const { canManage } = access(project);
    return {
      stats: timeStats(mr.time_stats),
      actor,
      updated: mr.updated_at,
      canManage,
      canLog: canManage,
      next: null,
    };
  }
  const mr = data.project?.mergeRequest;
  if (
    !mr ||
    globalId('Project', data.project?.id) !==
      globalId('Project', scope.projectId) ||
    globalId('MergeRequest', mr.id) !==
      globalId('MergeRequest', scope.requestId) ||
    mr.iid !== String(scope.iid) ||
    typeof mr.updatedAt !== 'string' ||
    !Number.isFinite(Date.parse(mr.updatedAt))
  )
    throw stale();
  const actor = Number(globalId('User', data.currentUser?.id).split('/').pop());
  if (scope.userId != null && actor !== scope.userId) throw stale();
  const stats = timeStats({
    time_estimate: mr.timeEstimate,
    total_time_spent: mr.totalTimeSpent,
    human_time_estimate: mr.humanTimeEstimate,
    human_total_time_spent: mr.humanTotalTimeSpent,
  });
  const logs = mr.timelogs,
    page = logs?.pageInfo;
  if (
    !logs ||
    !Array.isArray(logs.nodes) ||
    !page ||
    typeof page.hasNextPage !== 'boolean' ||
    (page.hasNextPage &&
      (!logs.nodes.length ||
        typeof page.endCursor !== 'string' ||
        !page.endCursor ||
        page.endCursor === after))
  )
    throw invalid();
  const current = {
    ...project,
    archived: project.archived || data.project?.archived === true,
  };
  const entries = logs.nodes.map((node) =>
    entry(node, after, writable(current)),
  );
  if (new Set(entries.map((item) => item.id)).size !== entries.length)
    throw invalid();
  return {
    stats,
    updated: mr.updatedAt,
    actor,
    ...access(current, mr.userPermissions?.adminMergeRequest),
    entries,
    next: page.hasNextPage ? page.endCursor : null,
  };
}

export async function moreTime(
  scope: TimeScope,
  report: TimeReport,
  signal: AbortSignal,
) {
  if (!report.next || !report.entries) return report;
  const next = await readTime(scope, signal, report.next);
  if (!compatible(report, next) || !next.entries) throw stale();
  const ids = new Set(report.entries.map((item) => item.id));
  if (
    next.entries.some((item) => ids.has(item.id)) ||
    (next.next && report.entries.some((item) => item.after === next.next))
  )
    throw stale();
  return {
    ...report,
    entries: [...report.entries, ...next.entries],
    next: next.next,
  };
}
