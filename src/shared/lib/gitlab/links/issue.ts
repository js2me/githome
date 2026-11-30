import { parseWebUrl } from './gitlab-url';

export function parseIssueLocation(input: string) {
  const url = parseWebUrl(input.trim());
  if (!url || url.username || url.password) return;
  const match = /^\/(.+?)\/-\/issues\/([1-9]\d*)\/?$/.exec(url.pathname);
  const iid = Number(match?.[2]);
  if (!match || !Number.isSafeInteger(iid)) return;
  return { origin: url.origin, path: `/${match[1]}`, iid };
}
