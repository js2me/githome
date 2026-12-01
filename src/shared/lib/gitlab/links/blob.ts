import { parseWebUrl } from './gitlab-url';

export function parseBlobLocation(input: string) {
  const url = parseWebUrl(input.trim());
  if (!url || url.username || url.password) return;

  const match = url.pathname.match(/^(\/(?:[^/]+\/)+?[^/]+)\/-\/blob\/(.+)$/);
  if (!match) return;

  try {
    const parts = match[2].split('/').map(decodeURIComponent);
    if (
      parts.length < 2 ||
      parts
        .flatMap((part) => part.split('/'))
        .some(
          (part) =>
            !part || part === '.' || part === '..' || part.includes('\0'),
        )
    )
      return;

    const type = url.searchParams.get('ref_type');
    const refType = type === 'heads' || type === 'tags' ? type : undefined;
    return { origin: url.origin, path: match[1], parts, refType };
  } catch {
    return;
  }
}
