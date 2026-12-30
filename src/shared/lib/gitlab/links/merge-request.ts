import {
  mergeRequestFilterQuery,
  readMergeRequestFilters,
} from '../merge-request-filters';
import { positiveId } from '../merge-request-list/advanced';
import { requestFiltersFromLink } from '../merge-request-list/from-link';
import { parseWebUrl } from './gitlab-url';

export function parseMergeRequestLocation(input: string) {
  const url = parseWebUrl(input.trim());
  if (!url || url.username || url.password) return;

  const match = url.pathname.match(
    /^\/(.+?)\/(?:-\/)?merge_requests\/(\d+)(?:\/.*)?$/,
  );
  const iid = Number(match?.[2]);
  if (!match || !Number.isSafeInteger(iid) || iid < 1) return;

  return { origin: url.origin, path: `/${match[1]}`, iid };
}

export function parseMergeRequestsLocation(
  input: string,
  kind: 'group' | 'project' = 'project',
) {
  const url = parseWebUrl(input.trim());
  if (
    !url ||
    url.username ||
    url.password ||
    (kind === 'group'
      ? !url.pathname.includes('/groups/')
      : url.pathname.startsWith('/groups/'))
  )
    return;

  const match = /^\/((?:[^/]+\/)+[^/]+)\/-\/merge_requests\/?$/.exec(
    url.pathname,
  );
  if (!match) return;

  const params = url.searchParams;
  const state = params.get('state');
  const username = (key: string) => params.get(key) ?? params.get(`${key}[]`);
  const wip = params.get('wip');
  const sort = params.get('sort');
  const combined = sort?.match(/^(.+)_(asc|desc)$/);
  const field = combined?.[1];
  const filters = mergeRequestFilterQuery(
    readMergeRequestFilters({
      ...requestFiltersFromLink(params),
      ...(kind === 'group'
        ? {
            source_project_id: params.get('source_project_id'),
            non_archived: params.get('non_archived'),
          }
        : {}),
      reviewer: username('reviewer_username'),
      source_branch: params.get('source_branch'),
      target_branch: params.get('target_branch'),
      milestone: params.get('milestone_title') ?? params.get('milestone'),
      labels: [
        ...params.getAll('label_name[]'),
        ...params.getAll('labels'),
        ...params.getAll('labels[]'),
      ].join(','),
      draft:
        params.get('draft') ??
        (wip === 'yes' ? 'true' : wip === 'no' ? 'false' : null),
      order_by:
        params.get('order_by') ??
        (field && ['created', 'updated', 'merged'].includes(field)
          ? `${field}_at`
          : field),
      sort: combined?.[2] ?? sort,
    }),
  );
  const iids =
    kind === 'project' ? params.getAll('iids[]').filter(positiveId) : [];
  const authorId = params.get('author_id');
  return {
    origin: url.origin,
    path: `/${match[1]}`,
    state:
      state === 'all' ||
      state === 'opened' ||
      state === 'merged' ||
      state === 'closed'
        ? state
        : null,
    search:
      params.get('search') || iids.map((iid) => `!${iid}`).join(',') || null,
    author:
      username('author_username') ??
      (authorId && positiveId(authorId) ? `#${authorId}` : null),
    filters: Object.fromEntries(
      Object.entries(filters).filter(([, value]) => value != null),
    ),
  };
}
