import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import type { EnvironmentTarget } from './types';

export const httpLink = (value: string | null | undefined, base: string) => {
  if (!value || !URL.canParse(value, `${base}/`)) return;
  const url = new URL(value, `${base}/`);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  )
    return;
  return url.href;
};

export const localGitlabPath = (gitlabUrl: string, value?: string) => {
  const base = new URL(normalizeGitlabBaseUrl(gitlabUrl));
  const href = httpLink(value, base.href.replace(/\/$/, ''));
  if (!href) return;
  const url = new URL(href);
  const prefix = base.pathname.replace(/\/+$/, '');
  if (url.origin !== base.origin || !url.pathname.startsWith(`${prefix}/`))
    return;
  return url.pathname.slice(prefix.length);
};

export const environmentActionTarget = (
  gitlabUrl: string,
  value: string | undefined,
  action: 'play' | 'stop',
): EnvironmentTarget | undefined => {
  const path = localGitlabPath(gitlabUrl, value);
  const match = path?.match(
    action === 'play'
      ? /^\/(.+)\/-\/(?:jobs|builds)\/([1-9]\d*)\/play(?:\.json)?$/
      : /^\/(.+)\/-\/environments\/([1-9]\d*)\/stop(?:\.json)?$/,
  );
  if (!match) return;
  const id = Number(match[2]);
  if (!Number.isSafeInteger(id)) return;
  try {
    return { project: decodeURIComponent(match[1]), id };
  } catch {
    return;
  }
};

export const pipelineProjectPath = (
  gitlabUrl: string,
  pipelineUrl?: string,
) => {
  const match = localGitlabPath(gitlabUrl, pipelineUrl)?.match(
    /^\/(.+)\/-\/pipelines\/\d+$/,
  );
  if (!match) return;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return;
  }
};
