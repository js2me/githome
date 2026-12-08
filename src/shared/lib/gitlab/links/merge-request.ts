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

  const state = url.searchParams.get('state');
  const username = (key: string) =>
    url.searchParams.get(key) ?? url.searchParams.get(`${key}[]`);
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
    assignee: username('assignee_username'),
  };
}
