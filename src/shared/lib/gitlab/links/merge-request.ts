import {
  mergeRequestFilterQuery,
  readMergeRequestFilters,
} from '../merge-request-filters';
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

export function parseMergeRequestsLocation(input: string) {
  const url = parseWebUrl(input.trim());
  if (
    !url ||
    url.username ||
    url.password ||
    url.pathname.startsWith('/groups/')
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
      assignee: username('assignee_username'),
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
    search: url.searchParams.get('search'),
    author: username('author_username'),
    filters,
  };
}
