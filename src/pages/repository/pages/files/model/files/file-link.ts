import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';

export function fileProviderUrl(
  repositoryUrl: string,
  provider: 'gitlab' | 'github',
  ref: string,
  path: string,
  line?: number,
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
  url.hash = line === undefined ? '' : `L${line}`;
  return url.toString();
}
