import type { CloudRequest } from '@/shared/api/forge/cloud-client';
import { nextGithubPage } from '../list';

interface CodeMatch {
  path: string;
  text_matches?: { fragment: string }[];
}

export const createGithubCodeSearchApi = (request: CloudRequest) => ({
  searchCode: async (
    repository: string,
    query: string,
    cursor: string | undefined,
    signal: AbortSignal,
  ) => {
    const term = query.replace(/["\\]/g, ' ').trim();
    if (!term || !/^[\w.-]+\/[\w.-]+$/.test(repository)) return { items: [] };
    const { data, headers } = await request<{ items: CodeMatch[] }>(
      cursor ??
        `/search/code?q=${encodeURIComponent(`repo:${repository} in:file "${term}"`)}&per_page=30`,
      signal,
      undefined,
      'GET',
      'json',
      'application/vnd.github.text-match+json',
    );
    return { items: data.items, nextCursor: nextGithubPage(headers) };
  },
});
