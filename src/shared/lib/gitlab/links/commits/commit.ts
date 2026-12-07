import { parseWebUrl } from '../gitlab-url';

export function parseCommitLocation(input: string) {
  const url = parseWebUrl(input.trim());
  if (!url || url.username || url.password) return;

  const match =
    /^(\/(?:[^/]+\/)+?[^/]+)\/-\/commit\/([0-9a-fA-F]{7,64})\/?$/.exec(
      url.pathname,
    );
  if (!match) return;

  return { origin: url.origin, path: match[1], sha: match[2] };
}
