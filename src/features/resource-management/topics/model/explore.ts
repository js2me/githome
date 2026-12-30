import { topicName } from '@/shared/api/gitlab/endpoints/projects/topics/names';
import {
  normalizeGitlabBaseUrl,
  parseWebUrl,
} from '@/shared/lib/gitlab/links/gitlab-url';

export function topicUrl(server: string, value: unknown) {
  if (
    !topicName(value) ||
    value === '.' ||
    value === '..' ||
    !value.isWellFormed()
  )
    return;
  const origin = parseWebUrl(normalizeGitlabBaseUrl(server));
  if (
    !origin ||
    origin.username ||
    origin.password ||
    origin.hash ||
    origin.search
  )
    return;
  origin.pathname = `${origin.pathname.replace(/\/+$/, '')}/explore/projects/topics/${encodeURIComponent(value)}`;
  return origin.href;
}
