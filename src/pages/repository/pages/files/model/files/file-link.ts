import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';

export interface SelectedLines {
  anchor: number;
  start: number;
  end: number;
}

export function selectFileLines(
  line: number,
  extend: boolean,
  previous?: { start: number; anchor?: number },
): SelectedLines {
  const anchor =
    extend && previous ? (previous.anchor ?? previous.start) : line;
  return { anchor, start: Math.min(anchor, line), end: Math.max(anchor, line) };
}

export function fileProviderUrl(
  repositoryUrl: string,
  provider: 'gitlab' | 'github',
  ref: string,
  path: string,
  line?: number,
  endLine?: number,
) {
  const url = parseWebUrl(repositoryUrl);
  if (!url || url.username || url.password) return undefined;

  const encodePath = (value: string) =>
    value.split('/').map(encodeURIComponent).join('/');
  const prefix = provider === 'gitlab' ? '/-/blob/' : '/blob/';
  const reference =
    provider === 'gitlab' ? encodeURIComponent(ref) : encodePath(ref);
  url.pathname =
    url.pathname.replace(/\/+$/, '') +
    prefix +
    reference +
    '/' +
    encodePath(path);
  url.search = '';
  const suffix =
    line && endLine && endLine > line
      ? `-${provider === 'github' ? 'L' : ''}${endLine}`
      : '';
  url.hash = line === undefined ? '' : `L${line}${suffix}`;
  return url.toString();
}
