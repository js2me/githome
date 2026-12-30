import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabPath,
  GitLabApiError,
  GitLabGraphqlError,
  gitlabFetch,
} from '../../../client';
import { fetchPaginatedItemsByKey } from '../../../fetch-paginated-items';
import { positive } from '../../merge-requests/approval-rules/contracts';
import { readAccess } from '../planning/access';
import type { PlanningScope } from '../planning/scope';
import {
  type Badge,
  type BadgeFields,
  type BadgeReport,
  basePath,
  changed,
  denied,
  same,
} from './contracts';
import { fields, preview, validName } from './urls';

export function badgeError(error: unknown) {
  if (
    error instanceof LocalizedError &&
    (error.key.startsWith('badges.') || error.key === 'resourceLabels.limited')
  )
    return error;
  if (
    error instanceof GitLabGraphqlError ||
    (error instanceof GitLabApiError && [401, 403, 404].includes(error.status))
  )
    return denied();
  if (error instanceof GitLabApiError && error.status === 429)
    return new LocalizedError('resourceLabels.limited');
  return new LocalizedError('badges.failed');
}
export function parseBadge(
  scope: PlanningScope,
  row: Record<string, unknown>,
): Badge {
  const project = scope.kind === 'projects';
  if (
    !positive(row?.id) ||
    !(row.kind === 'group' || (project && row.kind === 'project'))
  )
    throw changed();
  const own = project ? row.kind === 'project' : true;
  if (
    (row.group_id != null && !project && row.group_id !== scope.id) ||
    (row.project_id != null &&
      (!project || !own || row.project_id !== scope.id))
  )
    throw changed();
  const name = row.name ?? '';
  const badge: Badge = { id: row.id, own, name: validName(name) ? name : '' };
  try {
    if (!validName(name)) return badge;
    const input = fields({
      name,
      link: row.link_url as string,
      image: row.image_url as string,
    });
    return { ...badge, fields: input, preview: preview(input, row) };
  } catch {
    // Legacy and unsafe URLs never enter the visible dialog or the query cache.
    return badge;
  }
}
export async function readBadges(
  scope: PlanningScope,
  signal: AbortSignal,
): Promise<BadgeReport> {
  signal.throwIfAborted();
  try {
    const access = await readAccess(scope, 'badges', signal);
    signal.throwIfAborted();
    const ids = new Set<number>();
    const rows = await fetchPaginatedItemsByKey(
      (item: Record<string, unknown>) => {
        if (!positive(item?.id) || ids.has(item.id)) throw changed();
        ids.add(item.id);
        return item.id;
      },
      scope.connection,
      basePath(scope),
      {},
      signal,
      undefined,
      'no-store',
    );
    signal.throwIfAborted();
    return { access, items: rows.map((row) => parseBadge(scope, row)) };
  } catch (error) {
    signal.throwIfAborted();
    throw badgeError(error);
  }
}
export async function badgeSummary(scope: PlanningScope, signal: AbortSignal) {
  const endpoint = buildGitlabPath(basePath(scope), { page: 1, per_page: 4 });
  const response = await gitlabFetch(scope.connection, endpoint, signal, {
    cache: 'no-store',
    redirect: 'error',
  });
  const data = await response.json();
  if (!Array.isArray(data)) throw changed();
  return data.slice(0, 4).map((row) => {
    const { id, name } = parseBadge(scope, row);
    return { id, name };
  });
}
export async function renderBadge(
  scope: PlanningScope,
  report: BadgeReport,
  input: BadgeFields,
  signal: AbortSignal,
  current: () => boolean,
) {
  signal.throwIfAborted();
  const next = fields(input);
  if (!current() || !report.access.manage) throw denied();
  const target = { ...scope, connection: { ...scope.connection } };
  try {
    const access = await readAccess(target, 'badges', signal);
    signal.throwIfAborted();
    if (
      !current() ||
      !same(access, report.access) ||
      !same(next, fields(input)) ||
      scope.connection.gitToken !== target.connection.gitToken
    )
      throw changed();
    const path = buildGitlabPath(`${basePath(target)}/render`, {
      link_url: next.link,
      image_url: next.image,
    });
    const response = await gitlabFetch(target.connection, path, signal, {
      cache: 'no-store',
      redirect: 'error',
    });
    const row = await response.json();
    signal.throwIfAborted();
    if (!current()) throw changed();
    return preview(next, row);
  } catch (error) {
    signal.throwIfAborted();
    throw badgeError(error);
  }
}
