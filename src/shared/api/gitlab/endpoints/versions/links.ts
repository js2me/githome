import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  type AssetFields,
  assetTypes,
  type ReleaseAsset,
  type Scope,
  validId,
} from './contracts';

// These are links for the system browser, never authenticated API requests.
export function safeLink(value: string, token: string) {
  if (
    typeof value !== 'string' ||
    !/^(https?|ftp):\/\//i.test(value) ||
    /[\s\\]/.test(value) ||
    !URL.canParse(value)
  )
    return;
  const url = new URL(value);
  if (
    url.username ||
    url.password ||
    !url.hostname ||
    [...url.searchParams.keys()].some((key) =>
      /^(private[-_]?token|access[-_]?token|job[-_]?token|authorization)$/i.test(
        key,
      ),
    )
  )
    return;
  try {
    const decoded = decodeURIComponent(value);
    if (token && (value.includes(token) || decoded.includes(token))) return;
  } catch {
    return;
  }
  return url.href;
}

function validAssetPath(path: string) {
  return (
    /^\/[a-zA-Z0-9_./-]+$/.test(path) &&
    path
      .slice(1)
      .split('/')
      .every((part) => !!part && part !== '.' && part !== '..')
  );
}

// Without a direct download path GitLab returns the original asset URL.
export function directDownload(scope: Scope, link: ReleaseAsset) {
  if (!link.direct_asset_url || link.direct_asset_url === link.url) return;
  const href = safeLink(link.direct_asset_url, scope.connection.gitToken);
  if (!href || !safeLink(link.url, scope.connection.gitToken)) return;
  const base = normalizeGitlabBaseUrl(scope.connection.gitlabUrl);
  if (!URL.canParse(base)) return;
  const url = new URL(href);
  const project = new URL(`${base}/${scope.projectPath}`);
  if (url.origin !== project.origin || url.search || url.hash) return;
  const prefix = `${project.pathname}/-/releases/${scope.name}/downloads`;
  const pathname = decodeURIComponent(url.pathname);
  if (!pathname.startsWith(prefix)) return;
  const path = pathname.slice(prefix.length);
  return validAssetPath(path) ? { href, path } : undefined;
}

export function validLink(link: ReleaseAsset) {
  return (
    validId(link?.id) &&
    typeof link.name === 'string' &&
    !!link.name &&
    typeof link.url === 'string' &&
    !!link.url &&
    assetTypes.includes(link.link_type) &&
    (link.direct_asset_url == null || typeof link.direct_asset_url === 'string')
  );
}

export function checkAsset(
  fields: AssetFields,
  links: ReleaseAsset[],
  token: string,
  id?: number,
) {
  const path = fields.direct_asset_path;
  if (
    !fields.name.trim() ||
    !safeLink(fields.url, token) ||
    !assetTypes.includes(fields.link_type)
  )
    throw new LocalizedError('versionActions.invalidAsset');
  if (path && !validAssetPath(path))
    throw new LocalizedError('versionActions.invalidPath');
  if (
    links.some(
      (link) =>
        link.id !== id &&
        (link.url === fields.url || link.name === fields.name),
    )
  )
    throw new LocalizedError('versionActions.duplicate');
}

export function sameLink(a: ReleaseAsset, b: ReleaseAsset) {
  return (
    validLink(b) &&
    a.id === b.id &&
    a.name === b.name &&
    a.url === b.url &&
    a.link_type === b.link_type &&
    a.direct_asset_url === b.direct_asset_url
  );
}
