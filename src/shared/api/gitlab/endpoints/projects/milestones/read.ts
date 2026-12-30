import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  GitLabApiError,
  GitLabGraphqlError,
  gitlabGraphql,
} from '../../../client';
import { fetchPaginatedItemsByKey } from '../../../fetch-paginated-items';
import { count, positive } from '../../merge-requests/approval-rules/contracts';
import { readAccess } from '../planning/access';
import type { PlanningScope } from '../planning/scope';
import {
  basePath,
  changed,
  denied,
  duplicate,
  type Milestone,
  type MilestoneReport,
} from './contracts';
import { parseMilestone } from './normalize';

function page(
  scope: PlanningScope,
  signal: AbortSignal,
  query: Record<string, string | boolean>,
) {
  const ids = new Set<number>();
  return fetchPaginatedItemsByKey(
    (item: Record<string, unknown>) => {
      if (!positive(item?.id) || ids.has(item.id)) throw changed();
      ids.add(item.id);
      return item.id;
    },
    scope.connection,
    basePath(scope),
    query,
    signal,
    undefined,
    'no-store',
  );
}
export function milestoneError(error: unknown) {
  if (
    error instanceof LocalizedError &&
    (error.key.startsWith('milestones.') ||
      error.key === 'resourceLabels.limited')
  )
    return error;
  if (
    error instanceof GitLabGraphqlError ||
    (error instanceof GitLabApiError && [401, 403, 404].includes(error.status))
  )
    return denied();
  if (error instanceof GitLabApiError && error.status === 429)
    return new LocalizedError('resourceLabels.limited');
  return new LocalizedError('milestones.failed');
}
export async function readMilestones(
  scope: PlanningScope,
  signal: AbortSignal,
): Promise<MilestoneReport> {
  signal.throwIfAborted();
  try {
    const access = await readAccess(scope, 'milestones', signal);
    signal.throwIfAborted();
    const rows = await page(scope, signal, {
      include_ancestors: true,
      ...(scope.kind === 'groups' && { include_descendants: false }),
    });
    signal.throwIfAborted();
    return { access, items: rows.map((row) => parseMilestone(scope, row)) };
  } catch (error) {
    signal.throwIfAborted();
    throw milestoneError(error);
  }
}
// Fetch only matching descendant titles. Loading every child project and
// milestone would be expensive and could still omit inaccessible projects.
export async function checkDescendants(
  scope: PlanningScope,
  title: string,
  signal: AbortSignal,
) {
  if (scope.kind !== 'groups') return;
  try {
    const matches = await page(scope, signal, {
      title,
      include_ancestors: false,
      include_descendants: true,
    });
    if (matches.some((row) => row.title === title)) throw duplicate();
  } catch (error) {
    signal.throwIfAborted();
    throw milestoneError(error);
  }
}
interface Details {
  currentUser?: { id?: string };
  milestone?: {
    id?: string;
    title?: string;
    group?: { id?: string };
    project?: { id?: string };
    stats?: { closedIssuesCount?: number; totalIssuesCount?: number };
  };
}
export async function milestoneProgress(
  scope: PlanningScope,
  actor: string,
  item: Milestone,
  signal: AbortSignal,
) {
  const id = `gid://gitlab/Milestone/${item.id}`;
  const data = await gitlabGraphql<Details>(
    scope.connection,
    `query MilestoneProgress($id:MilestoneID!){
 currentUser{id}
 milestone(id:$id){ id title group{id} project{id} stats{closedIssuesCount totalIssuesCount} }
 }`,
    { id },
    signal,
  );
  signal.throwIfAborted();
  const row = data?.milestone;
  if (
    data?.currentUser?.id !== actor ||
    row?.id !== id ||
    row.title !== item.title ||
    (item.group
      ? row.group?.id !== `gid://gitlab/Group/${item.group}`
      : row.project?.id !== `gid://gitlab/Project/${scope.id}`)
  )
    return;
  const total = row.stats?.totalIssuesCount;
  const closed = row.stats?.closedIssuesCount;
  if (count(total) && count(closed) && closed <= total)
    return { closed, total };
}
