import type { GitLabUserProfile } from '@/shared/api/gitlab/endpoints/get-user-profile';
import {
  normalizeGitlabBaseUrl,
  parseWebUrl,
} from '@/shared/lib/gitlab/links/gitlab-url';
import { parseUserReference } from '@/shared/lib/navigation/user-profile';

export function publicWebHref(value?: string | null) {
  const url = parseWebUrl(value?.trim() ?? '');
  if (url && !url.username && !url.password) return url.href;
}

export function gitlabProfileHref(
  user: Pick<GitLabUserProfile, 'web_url' | 'username'>,
  gitlabUrl: string,
) {
  const fromApi = publicWebHref(user.web_url);
  if (fromApi) return fromApi;

  const base = parseWebUrl(normalizeGitlabBaseUrl(gitlabUrl));
  if (
    !base ||
    base.username ||
    base.password ||
    !parseUserReference(`@${user.username}`)
  ) {
    return;
  }
  base.pathname = `${base.pathname.replace(/\/+$/, '')}/${encodeURIComponent(user.username)}`;
  base.search = '';
  base.hash = '';
  return base.href;
}

export function publicEmailHref(email?: string | null) {
  const match = /^([a-z0-9.!#$%&'*+/=?^_`{|}~-]+)@([a-z0-9.-]+)$/i.exec(
    email?.trim() ?? '',
  );
  if (match) return `mailto:${encodeURIComponent(match[1])}@${match[2]}`;
}
