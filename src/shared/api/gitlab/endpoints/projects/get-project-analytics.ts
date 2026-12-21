import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { buildGitlabPath, gitlabFetch } from '../../client';
import type {
  GitLabCommitDC,
  GitLabMergeRequestDC,
  GitLabProjectAnalyticsDC,
} from '../../data-contracts';

const PER_PAGE = 100;
const MAX_PAGES = 100;
const MERGE_REQUEST_STATS_CONCURRENCY = 6;

const getAllPages = async <TItem>(
  connection: GitLabConnection,
  path: string,
  query: Record<string, string | number | boolean | null | undefined>,
  signal: AbortSignal,
  onPage?: (items: TItem[]) => void,
): Promise<TItem[]> => {
  const items: TItem[] = [];

  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const response = await gitlabFetch(
      connection,
      buildGitlabPath(path, { ...query, page }),
      signal,
    );
    const pageItems = (await response.json()) as TItem[];
    items.push(...pageItems);
    onPage?.(items);

    const nextPage = response.headers.get('X-Next-Page');
    if (nextPage) {
      continue;
    }

    if (pageItems.length < PER_PAGE) {
      break;
    }
  }

  return items;
};

const getMergeRequestChangedFileCount = async (
  connection: GitLabConnection,
  projectId: number,
  mergeRequest: GitLabMergeRequestDC,
  signal: AbortSignal,
) => {
  const mergeRequestPath = `/projects/${projectId}/merge_requests/${mergeRequest.iid}`;
  const detailResponse = await gitlabFetch(
    connection,
    buildGitlabPath(mergeRequestPath, { with_stats: true }),
    signal,
  );
  const detail = (await detailResponse.json()) as GitLabMergeRequestDC;

  if (detail.changes_count != null) {
    return detail.changes_count;
  }

  const diffs = await getAllPages<unknown>(
    connection,
    `${mergeRequestPath}/diffs`,
    { per_page: PER_PAGE },
    signal,
  );
  return diffs.length === MAX_PAGES * PER_PAGE
    ? `${diffs.length}+`
    : String(diffs.length);
};

export const enrichMergeRequestsWithChangeCounts = async (
  connection: GitLabConnection,
  projectIdFor: (request: GitLabMergeRequestDC) => number | undefined,
  mergeRequests: GitLabMergeRequestDC[],
  signal: AbortSignal,
  onBatch?: (mergeRequests: GitLabMergeRequestDC[]) => void,
) => {
  const enriched: GitLabMergeRequestDC[] = [];

  for (
    let offset = 0;
    offset < mergeRequests.length;
    offset += MERGE_REQUEST_STATS_CONCURRENCY
  ) {
    const batch = mergeRequests.slice(
      offset,
      offset + MERGE_REQUEST_STATS_CONCURRENCY,
    );
    enriched.push(
      ...(await Promise.all(
        batch.map(async (mergeRequest) => {
          const projectId = projectIdFor(mergeRequest);
          if (!projectId || mergeRequest.changes_count) return mergeRequest;
          try {
            return {
              ...mergeRequest,
              changes_count: await getMergeRequestChangedFileCount(
                connection,
                projectId,
                mergeRequest,
                signal,
              ),
            };
          } catch {
            signal.throwIfAborted();
            return mergeRequest;
          }
        }),
      )),
    );
    onBatch?.([...enriched, ...mergeRequests.slice(enriched.length)]);
  }

  return enriched;
};

export const getProjectAnalytics = async (
  connection: GitLabConnection,
  projectId: number,
  defaultBranch: string | null,
  since: string,
  until: string,
  signal: AbortSignal,
  onProgress?: (analytics: GitLabProjectAnalyticsDC) => void,
): Promise<GitLabProjectAnalyticsDC> => {
  const start = Date.parse(since);
  const end = Date.parse(until);
  const mergedInRange = (items: GitLabMergeRequestDC[]) =>
    items.filter((request) => {
      const time = Date.parse(request.merged_at ?? '');
      return time >= start && time <= end;
    });
  let commits: GitLabCommitDC[] = [];
  let mergedMergeRequests: GitLabMergeRequestDC[] = [];
  const publishProgress = () =>
    onProgress?.({
      commits: [...commits],
      mergedMergeRequests: [...mergedMergeRequests],
    });

  const [loadedCommits, loadedMergeRequests] = await Promise.all([
    getAllPages<GitLabCommitDC>(
      connection,
      `/projects/${projectId}/repository/commits`,
      {
        ref_name: defaultBranch,
        since,
        until,
        per_page: PER_PAGE,
      },
      signal,
      (items) => {
        commits = items;
        publishProgress();
      },
    ),
    getAllPages<GitLabMergeRequestDC>(
      connection,
      `/projects/${projectId}/merge_requests`,
      {
        state: 'merged',
        updated_after: since,
        order_by: 'updated_at',
        sort: 'desc',
        per_page: PER_PAGE,
      },
      signal,
      (items) => {
        mergedMergeRequests = mergedInRange(items);
        publishProgress();
      },
    ),
  ]);

  commits = loadedCommits;
  mergedMergeRequests = mergedInRange(loadedMergeRequests);
  publishProgress();

  return {
    commits,
    mergedMergeRequests: await enrichMergeRequestsWithChangeCounts(
      connection,
      () => projectId,
      mergedMergeRequests,
      signal,
      (items) => {
        mergedMergeRequests = items;
        publishProgress();
      },
    ),
  };
};
