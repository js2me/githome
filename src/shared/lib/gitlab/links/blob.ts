import { parseWebUrl } from './gitlab-url';

export function parseBlobLineRange(anchor: string | null | undefined) {
  const match = /^#?L([1-9]\d*)(?:-L?([1-9]\d*))?$/.exec(anchor ?? '');
  if (!match) return;
  const start = Number(match[1]);
  const end = Number(match[2] ?? start);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end < start)
    return;
  return { start, end };
}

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
    const lines = parseBlobLineRange(url.hash);
    const anchor =
      !lines && url.hash ? decodeURIComponent(url.hash.slice(1)) : undefined;
    return {
      origin: url.origin,
      path: match[1],
      parts,
      refType,
      lines,
      anchor,
    };
  } catch {
    return;
  }
}
