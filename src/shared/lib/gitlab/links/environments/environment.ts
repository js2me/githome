import { parseWebUrl } from '../gitlab-url';

export function parseEnvironmentLocation(input: string) {
  const url = parseWebUrl(input.trim());
  if (!url || url.username || url.password) return;

  const match = /^\/((?:[^/]+\/)+[^/]+)\/-\/environments\/([1-9]\d*)\/?$/.exec(
    url.pathname,
  );
  const id = Number(match?.[2]);
  if (!match || !Number.isSafeInteger(id)) return;

  return { origin: url.origin, path: `/${match[1]}`, id };
}

export function parseEnvironmentsLocation(input: string) {
  const url = parseWebUrl(input.trim());
  if (!url || url.username || url.password) return;
  const match =
    /^\/((?:[^/]+\/)+[^/]+)\/-\/environments(?:\/folders\/([^/]+))?\/?$/.exec(
      url.pathname,
    );
  if (!match) return;
  let folder: string | null = null;
  try {
    if (match[2]) {
      folder = decodeURIComponent(match[2]);
      if (folder === '.' || folder === '..' || folder.includes('/')) return;
    }
  } catch {
    return;
  }
  return {
    origin: url.origin,
    path: `/${match[1]}`,
    scope: url.searchParams.get('scope') === 'stopped' ? 'stopped' : null,
    search: url.searchParams.get('search'),
    folder,
    page: url.searchParams.get('page'),
  };
}
