import { parseWebUrl } from './gitlab-url';

export function parseIssueLocation(input: string) {
  const url = parseWebUrl(input.trim());
  if (!url || url.username || url.password) return;
  const match = /^\/(.+?)\/-\/(?:issues|work_items)\/([1-9]\d*)\/?$/.exec(
    url.pathname,
  );
  if (url.pathname.startsWith('/groups/') || match?.[1].includes('/-/')) return;
  const iid = Number(match?.[2]);
  if (!match || !Number.isSafeInteger(iid)) return;
  return { origin: url.origin, path: `/${match[1]}`, iid };
}
