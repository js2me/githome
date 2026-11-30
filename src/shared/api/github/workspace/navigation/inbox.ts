import {
  type CloudRequest,
  CloudRequestError,
} from '@/shared/api/forge/cloud-client';
import type { ForgePage } from '@/shared/api/forge/contracts';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { mapAccount, type User } from '../../comment';
import { nextGithubPage } from '../list';
import { type GithubInboxRequest, searchGithubInbox } from './inbox-search';

interface SearchIssue {
  number: number;
  title: string;
  repository_url: string;
  draft?: boolean;
  user?: User | null;
  updated_at?: string;
  comments?: number;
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
  ): Promise<ForgePage<GithubInboxRequest>> => {
    const qualifier = mode === 'mine' ? 'author' : 'review-requested';
    const phrase = title.replace(/["\\]/g, ' ').trim();
    const q = `is:pr is:open ${qualifier}:${username}${phrase ? ` in:title "${phrase}"` : ''}`;
    const graphqlCursor = cursor?.startsWith('search:')
      ? cursor.slice(7)
      : undefined;
    if (!cursor || graphqlCursor) {
      try {
        const page = await searchGithubInbox(request, q, graphqlCursor, signal);
        if (page) return page;
      } catch (error) {
        if (
          graphqlCursor ||
          !(error instanceof CloudRequestError) ||
          ![401, 403].includes(error.status)
        )
          throw error;
      }
      if (graphqlCursor) throw new LocalizedError('forge.inboxUnavailable');
    }
    const { data, headers } = await request<{ items: SearchIssue[] }>(
      cursor ??
        `/search/issues?q=${encodeURIComponent(q)}&sort=updated&order=desc&per_page=30`,
      signal,
    );
    return {
      items: data.items.flatMap(
        ({
          repository_url,
          number,
          title,
          draft,
          user,
          updated_at,
          comments,
        }) => {
          const repo =
            /^https:\/\/api\.github\.com\/repos\/([\w.-]+\/[\w.-]+)$/.exec(
              repository_url,
            )?.[1];
          return repo
            ? [
                {
                  repository: repo,
                  number,
                  title,
                  draft,
                  comments,
                  author: user ? mapAccount(user) : undefined,
                  updatedAt: updated_at,
                },
              ]
            : [];
        },
      ),
      nextCursor: nextGithubPage(headers),
    };
  },
});
