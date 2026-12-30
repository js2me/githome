import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { parseFetchPageResult } from '@/shared/lib/query/create-infinite-fetch-query';
import { buildGitlabPath, gitlabFetch } from '../../../client';
import type { GitLabProjectDC } from '../../../data-contracts';
import {
  type ForkItem,
  type ForkScope,
  isCount,
  validId,
  validPath,
} from './contracts';

interface Row extends GitLabProjectDC {
  import_status?: string;
  star_count?: number;
}
export type ForkFilter = 'all' | 'membership' | 'archived';
export type ForkOrder =
  | 'last_activity_at'
  | 'star_count'
  | 'created_at'
  | 'name';

export async function listForks(
  scope: ForkScope,
  {
    search,
    filter,
    order,
  }: { search: string; filter: ForkFilter; order: ForkOrder },
  signal: AbortSignal,
  page = 1,
  previous: ForkItem[] = [],
) {
  if (!validId(scope.id) || !validId(page))
    throw new LocalizedError('gitlab.gitlabReturnedAnInvalidList');
  const size = 20;
  const response = await gitlabFetch(
    scope.connection,
    buildGitlabPath(`/projects/${scope.id}/forks`, {
      per_page: size,
      page,
      search: search.trim() || undefined,
      order_by: order,
      sort: order === 'name' ? 'asc' : 'desc',
      ...(filter !== 'all' && { [filter]: true }),
    }),
    signal,
    { cache: 'no-store', redirect: 'error' },
  );
  const result = await parseFetchPageResult<Row>(response, page, size);
  if (
    !Array.isArray(result.items) ||
    result.items.length > size ||
    result.page !== page ||
    (!result.items.length && result.hasNextPage)
  )
    throw new LocalizedError('gitlab.gitlabReturnedAnInvalidList');
  const ids = new Set([scope.id, ...previous.map((item) => item.id)]);
  const items: ForkItem[] = result.items.map((row) => {
    if (!validId(row?.id) || !validPath(row.path_with_namespace))
      throw new LocalizedError('gitlab.gitlabReturnedAnInvalidList');
    if (ids.has(row.id))
      throw new LocalizedError('gitlab.gitlabReturnedADuplicatePage');
    ids.add(row.id);
    return {
      id: row.id,
      fullPath: row.path_with_namespace,
      visibility: row.visibility,
      archived: row.archived === true,
      status: row.import_status,
      stars: isCount(row.star_count) ? row.star_count : undefined,
      lastActivity:
        row.last_activity_at &&
        Number.isFinite(Date.parse(row.last_activity_at))
          ? row.last_activity_at
          : undefined,
    };
  });
  return { items: [...previous, ...items], more: result.hasNextPage };
}
