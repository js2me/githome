export const ACCOUNT_QUERY = 'account';
export const LOCAL_REPOSITORIES_PATH = '/local-repositories';

export function accountLocation({
  pathname,
  search,
}: {
  pathname: string;
  search: string;
}): { id: string; kind: 'gitlab' | 'cloud' | 'home' } | null {
  const cloud = /^\/forge\/([^/]+)\//.exec(pathname);
  if (cloud) {
    try {
      return { id: decodeURIComponent(cloud[1]), kind: 'cloud' };
    } catch {
      return { id: '', kind: 'cloud' };
    }
  }
  const kind =
    pathname === '/' ? 'home' : isGitLabPath(pathname) ? 'gitlab' : null;
  const id = new URLSearchParams(search).get(ACCOUNT_QUERY);
  return kind && id !== null ? { id, kind } : null;
}

export function isGitLabPath(pathname: string) {
  return (
    pathname === LOCAL_REPOSITORIES_PATH ||
    /^\/(repository|group|users)\//.test(pathname)
  );
}

export const accountQuery = (id: string) => ({ [ACCOUNT_QUERY]: id });
