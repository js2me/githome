import type { CloudRequest } from '@/shared/api/forge/cloud-client';
import { nextGithubPage } from '../list';

interface SearchIssue {
  number: number;
  title: string;
  repository_url: string;
  draft?: boolean;
}

export const parseGithubResource = (input: string) => {
  let url: URL | undefined;
  if (/^https?:\/\//i.test(input)) {
    try {
      url = new URL(input);
    } catch {
      return null;
    }
    if (
      url.protocol !== 'https:' ||
      url.hostname !== 'github.com' ||
      url.port ||
      url.username ||
      url.password
    )
      return null;
  }
  const path = (url?.pathname ?? input).replace(/^\/+|\/+$/g, '');
  const match =
    /^([a-z\d_.-]+\/[a-z\d_.-]+)(?:(?:\/pull\/|#)([1-9]\d*)(?:\/(?:files|commits))?)?$/i.exec(
      path,
    );
  if (
    !match ||
    match[1].split('/').some((part) => part === '.' || part === '..')
  )
    return null;
  const number = match[2] ? Number(match[2]) : null;
  return number !== null && !Number.isSafeInteger(number)
    ? null
    : { repository: match[1], number };
};

export const createGithubInboxApi = (request: CloudRequest) => ({
  listInbox: async (
    username: string,
    mode: 'review' | 'mine',
    title: string,
    cursor: string | undefined,
    signal: AbortSignal,
  ) => {
    const qualifier = mode === 'mine' ? 'author' : 'review-requested';
    const phrase = title.replace(/["\\]/g, ' ').trim();
    const q = `is:pr is:open ${qualifier}:${username}${phrase ? ` in:title "${phrase}"` : ''}`;
    const { data, headers } = await request<{ items: SearchIssue[] }>(
      cursor ??
        `/search/issues?q=${encodeURIComponent(q)}&sort=updated&order=desc&per_page=30`,
      signal,
    );
    return {
      items: data.items.flatMap(({ repository_url, number, title, draft }) => {
        const repo =
          /^https:\/\/api\.github\.com\/repos\/([\w.-]+\/[\w.-]+)$/.exec(
            repository_url,
          )?.[1];
        return repo ? [{ repository: repo, number, title, draft }] : [];
      }),
      nextCursor: nextGithubPage(headers),
    };
  },
});
