import {
  buildGitlabPath,
  fetchGitlabJson,
  GitLabApiError,
  gitlabFetch,
} from '@/shared/api/gitlab/client';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { RemoteRepository } from '../repository';

export interface CommitCount {
  count: number;
  partial?: boolean;
  range: string;
}
export interface Divergence {
  ahead: CommitCount;
  behind: CommitCount;
}
function invalid() {
  return new LocalizedError('branchDetails.countError');
}

// The diverging_commits flag is off on some GitLab installations. Read one
// topologically sorted page in each direction rather than downloading diffs.
// A full page without pagination headers can only establish a lower bound.
async function rangePage(api: RemoteRepository, from: string, to: string) {
  const range = `${from}..${to}`;
  const response = await gitlabFetch(
    api.connection,
    buildGitlabPath(`${api.path}/commits`, {
      ref_name: range,
      order: 'topo',
      per_page: 100,
      page: 1,
    }),
    api.signal,
    { cache: 'no-store' },
  );
  const { headers } = response;
  const page = headers.get('X-Page');
  const next = headers.get('X-Next-Page');
  const size = Number(headers.get('X-Per-Page') ?? 100);
  const rows = await response.json();
  if (
    !Array.isArray(rows) ||
    size < 1 ||
    !Number.isSafeInteger(size) ||
    rows.length > size ||
    (page && page !== '1') ||
    (next && next !== '2')
  )
    throw invalid();
  const ids = new Set<string>();
  for (const commit of rows) {
    if (
      !commit?.id ||
      !isFullCommitSha(commit.id) ||
      commit.id === from ||
      ids.has(commit.id)
    )
      throw invalid();
    ids.add(commit.id);
  }
  const partial =
    !!next ||
    /rel="next"/.test(headers.get('Link') ?? '') ||
    (next === null && ids.size === size);
  if ((ids.size > 0 && !ids.has(to)) || (!ids.size && partial)) throw invalid();
  return { ids, value: { range, count: ids.size, partial } };
}

export async function branchDivergence(
  api: RemoteRepository,
  from: string,
  to: string,
): Promise<Divergence> {
  api.signal.throwIfAborted();
  if (!isFullCommitSha(from) || !isFullCommitSha(to)) throw invalid();
  const ranges = (ahead: number, behind: number) => ({
    ahead: { count: ahead, range: `${from}..${to}` },
    behind: { count: behind, range: `${to}..${from}` },
  });
  if (from === to) return ranges(0, 0);
  try {
    const result = await fetchGitlabJson<{ ahead: number; behind: number }>(
      api.connection,
      `${api.path}/diverging_commits`,
      {
        query: { from, to, max_count: 0 },
        signal: api.signal,
        cache: 'no-store',
      },
    );
    if (
      !result ||
      !Number.isSafeInteger(result.ahead) ||
      result.ahead < 0 ||
      !Number.isSafeInteger(result.behind) ||
      result.behind < 0 ||
      (!result.ahead && !result.behind)
    )
      throw invalid();
    return ranges(result.ahead, result.behind);
  } catch (error) {
    api.signal.throwIfAborted();
    if (
      !(error instanceof GitLabApiError) ||
      ![404, 405].includes(error.status)
    )
      throw error;
  }
  const [ahead, behind] = await Promise.all([
    rangePage(api, from, to),
    rangePage(api, to, from),
  ]);
  if (
    (!ahead.ids.size && !behind.ids.size) ||
    [...ahead.ids].some((id) => behind.ids.has(id))
  )
    throw invalid();
  return { ahead: ahead.value, behind: behind.value };
}
