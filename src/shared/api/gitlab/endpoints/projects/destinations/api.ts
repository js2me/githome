import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { parseFetchPageResult } from '@/shared/lib/query/create-infinite-fetch-query';
import {
  buildGitlabPath,
  fetchGitlabJson,
  GitLabApiError,
  gitlabFetch,
} from '../../../client';
import type { Resource } from '../management';

export interface Destination {
  id: number;
  full_path: string;
  kind: 'group' | 'user' | 'namespace';
}

interface Result extends Partial<Destination> {
  name?: string;
  archived?: boolean;
  marked_for_deletion_on?: string | null;
  marked_for_deletion_at?: string | null;
}
type Source = Pick<Resource, 'kind' | 'id'>;

export function requiresParent(connection: GitLabConnection) {
  return (
    new URL(normalizeGitlabBaseUrl(connection.gitlabUrl)).hostname.replace(
      /\.$/,
      '',
    ) === 'gitlab.com'
  );
}

export async function canCreateTopLevel(
  connection: GitLabConnection,
  signal: AbortSignal,
) {
  const user = await fetchGitlabJson<{ can_create_group?: boolean }>(
    connection,
    '/user',
    { signal, cache: 'no-store' },
  );
  return user.can_create_group === true;
}

function asDestination(item: Result, group: boolean): Destination | undefined {
  if (
    !Number.isSafeInteger(item?.id) ||
    !item.id ||
    item.id < 0 ||
    !item.full_path ||
    item.archived ||
    item.marked_for_deletion_on ||
    item.marked_for_deletion_at ||
    (group && item.kind === 'user')
  )
    return;
  return {
    id: item.id,
    full_path: item.full_path,
    kind: group ? 'group' : (item.kind ?? 'namespace'),
  };
}

export function destinationId(input: string) {
  const match = /^#?([1-9]\d*)$/.exec(input.trim());
  if (match && Number.isSafeInteger(Number(match[1]))) return Number(match[1]);
}

async function byId(
  connection: GitLabConnection,
  groupsOnly: boolean,
  id: number,
  signal: AbortSignal,
) {
  const item = await fetchGitlabJson<Result>(
    connection,
    `/${groupsOnly ? 'groups' : 'namespaces'}/${id}`,
    {
      signal,
      cache: 'no-store',
      query: groupsOnly ? { with_projects: false } : undefined,
    },
  );
  const destination = asDestination(item, groupsOnly);
  if (!destination || destination.id !== id)
    throw new LocalizedError('management.destinationChanged');
  return { destination, name: item.name };
}

async function list(
  connection: GitLabConnection,
  path: string,
  search: string,
  page: number,
  signal: AbortSignal,
) {
  const per_page = 50;
  const response = await gitlabFetch(
    connection,
    buildGitlabPath(path, { search, page, per_page }),
    signal,
    { cache: 'no-store' },
  );
  const result = await parseFetchPageResult<Result>(response, page, per_page);
  if (!Array.isArray(result.items) || result.page !== page)
    throw new LocalizedError('gitlab.gitlabReturnedAnInvalidList');
  const items = result.items.flatMap((item) => {
    const candidate = asDestination(item, path !== '/namespaces');
    return candidate ? [candidate] : [];
  });
  return { items, more: result.hasNextPage && result.items.length > 0 };
}

// Older GitLab versions do not have transfer_locations. A denied lookup is
// different from a missing route and should stay visible to the user.
async function transferLocations(
  connection: GitLabConnection,
  source: Source,
  search: string,
  page: number,
  signal: AbortSignal,
) {
  try {
    return await list(
      connection,
      `/${source.kind}/${source.id}/transfer_locations`,
      search,
      page,
      signal,
    );
  } catch (error) {
    signal.throwIfAborted();
    if (
      error instanceof GitLabApiError &&
      [404, 405, 501].includes(error.status)
    )
      return;
    throw error;
  }
}

export async function findDestinations(
  connection: GitLabConnection,
  groupsOnly: boolean,
  source: Source | undefined,
  input: string,
  signal: AbortSignal,
  page = 1,
) {
  const id = destinationId(input);
  if (id) {
    const { destination } = await byId(connection, groupsOnly, id, signal);
    return { items: [destination], more: false };
  }
  const path = input.trim().replace(/^\/+|\/+$/g, '');
  const term = path.split('/').at(-1);
  if (!term) return { items: [], more: false };
  const options =
    source && (await transferLocations(connection, source, term, page, signal));
  const results =
    options ??
    (await list(
      connection,
      groupsOnly ? '/groups' : '/namespaces',
      term,
      page,
      signal,
    ));
  // transfer_locations only returns groups. Preserve transfers to personal namespaces.
  if (options && !groupsOnly && !path.includes('/') && page === 1) {
    const personal = await list(
      connection,
      '/namespaces',
      term,
      page,
      signal,
    ).catch(() => {
      signal.throwIfAborted();
      return undefined;
    });
    if (personal)
      results.items.unshift(
        ...personal.items.filter((item) => item.kind === 'user'),
      );
  }
  const prefix = path.slice(0, path.lastIndexOf('/') + 1).toLowerCase();
  return {
    items: results.items.filter(
      (item) =>
        (!groupsOnly || item.id !== source?.id) &&
        item.full_path.toLowerCase().startsWith(prefix),
    ),
    more: results.more,
  };
}

export async function verifyDestination(
  connection: GitLabConnection,
  target: unknown,
  expected: Destination | undefined,
  signal: AbortSignal,
  source?: Source,
) {
  if (target === undefined && !expected) return;
  if (
    !expected ||
    target !== expected.id ||
    !Number.isSafeInteger(target) ||
    expected.id < 1
  )
    throw new LocalizedError('management.invalidId');
  const { destination, name } = await byId(
    connection,
    expected.kind === 'group',
    expected.id,
    signal,
  );
  signal.throwIfAborted();
  if (
    destination.full_path !== expected.full_path ||
    destination.kind !== expected.kind
  )
    throw new LocalizedError('management.destinationChanged');
  if (!source || (source.kind === 'projects' && destination.kind === 'user'))
    return;
  const search = name || destination.full_path.split('/').at(-1)!;
  const seen = new Set<number>();
  for (let page = 1; ; page++) {
    const allowed = await transferLocations(
      connection,
      source,
      search,
      page,
      signal,
    );
    signal.throwIfAborted();
    if (!allowed) return;
    if (
      allowed.items.some(
        (item) => item.id === target && item.full_path === expected.full_path,
      )
    )
      return;
    if (!allowed.more || allowed.items.every((item) => seen.has(item.id)))
      break;
    for (const item of allowed.items) seen.add(item.id);
  }
  throw new LocalizedError('management.destinationChanged');
}
