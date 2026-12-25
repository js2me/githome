import type {
  GitLabCommitDC,
  GitLabMergeRequestDC,
} from '@/shared/api/gitlab/data-contracts';

export const DAY = 86_400_000;
export const HOUR = 3_600_000;
export const PERIODS = [7, 30, 90, 180] as const;
export const JIRA_SEGMENTS = ['with', 'without'] as const;
export const HISTOGRAM_LIMITS = [HOUR, DAY, 3 * DAY, 7 * DAY] as const;

export type Period = (typeof PERIODS)[number];
export type JiraFilter = 'all' | (typeof JIRA_SEGMENTS)[number];
export type Grouping = 'day' | 'week';
export type RequestSort = 'recent' | 'files' | 'slowest';

export function jiraKeys(request: GitLabMergeRequestDC) {
  const matches = [
    request.title,
    request.description,
    request.source_branch,
  ].flatMap((part) => part?.match(/\b[A-Z][A-Z0-9]+-\d+\b/g) ?? []);
  return [...new Set(matches.map((key) => key.toUpperCase()))];
}

export function requestFiles(value?: string) {
  if (!value || !/^\d+\+?$/.test(value)) return null;
  return Number.parseInt(value, 10);
}

export function mergeDuration(request: GitLabMergeRequestDC) {
  const duration =
    Date.parse(request.merged_at ?? '') - Date.parse(request.created_at ?? '');
  return Number.isFinite(duration) && duration >= 0 ? duration : null;
}

export function toRequestRow(
  request: GitLabMergeRequestDC,
  projectPath?: string,
) {
  const authorId = request.author?.id;
  const username = request.author?.username?.trim() ?? '';
  const name = request.author?.name?.trim() || username;
  const jira = jiraKeys(request);
  return {
    request,
    projectPath,
    username,
    name,
    authorKey: username
      ? `@${username.toLowerCase()}`
      : authorId
        ? `id:${authorId}`
        : `name:${name.toLowerCase()}`,
    branch: request.target_branch,
    jira,
    files: requestFiles(request.changes_count),
    filesCapped: request.changes_count?.endsWith('+') ?? false,
    duration: mergeDuration(request),
    mergedAt: Date.parse(request.merged_at ?? ''),
    searchText: [
      request.iid,
      `!${request.iid}`,
      request.title,
      projectPath,
      request.source_branch,
      request.target_branch,
      name,
      username,
      `@${username}`,
      ...jira,
    ]
      .join(' ')
      .toLowerCase(),
  };
}

export type RequestRow = ReturnType<typeof toRequestRow>;

export function filterRequests(
  rows: RequestRow[],
  {
    author,
    branch,
    jira,
    search,
  }: {
    author: string;
    branch: string;
    jira: JiraFilter;
    search: string;
  },
) {
  const tokens = search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return rows.filter(
    (row) =>
      (!author || row.authorKey === author) &&
      (!branch || row.branch === branch) &&
      (jira === 'all' || row.jira.length > 0 === (jira === 'with')) &&
      tokens.every((token) =>
        /^!\d+$/.test(token)
          ? token === `!${row.request.iid}`
          : row.searchText.includes(token),
      ),
  );
}

export function summarizeRequests(rows: RequestRow[]) {
  const durations: number[] = [];
  const histogram = Array.from(
    { length: HISTOGRAM_LIMITS.length + 1 },
    () => 0,
  );
  let linked = 0;
  let files = 0;
  let countedFiles = 0;
  let filesCapped = false;
  for (const row of rows) {
    if (row.jira.length) linked += 1;
    if (row.files !== null) {
      files += row.files;
      countedFiles += 1;
      filesCapped ||= row.filesCapped;
    }
    const { duration } = row;
    if (duration !== null) {
      durations.push(duration);
      const index = HISTOGRAM_LIMITS.findIndex((limit) => duration < limit);
      histogram[index < 0 ? HISTOGRAM_LIMITS.length : index] += 1;
    }
  }
  durations.sort((a, b) => a - b);
  const middle = Math.floor(durations.length / 2);
  const median = !durations.length
    ? null
    : durations.length % 2
      ? durations[middle]
      : (durations[middle - 1] + durations[middle]) / 2;
  return {
    linked,
    files,
    countedFiles,
    filesCapped,
    median,
    histogram,
    timed: durations.length,
  };
}

export function summarizeAuthors(rows: RequestRow[]) {
  const authors = new Map<
    string,
    {
      key: string;
      name: string;
      username: string;
      id?: number;
      avatarUrl?: string;
      count: number;
      files: number;
      countedFiles: number;
      filesCapped: boolean;
    }
  >();
  for (const row of rows) {
    const author = authors.get(row.authorKey) ?? {
      key: row.authorKey,
      name: row.name,
      username: row.username,
      id: row.request.author?.id,
      avatarUrl: undefined,
      count: 0,
      files: 0,
      countedFiles: 0,
      filesCapped: false,
    };
    author.id ??= row.request.author?.id;
    author.avatarUrl ||= row.request.author?.avatar_url?.trim() || undefined;
    author.count += 1;
    if (row.files !== null) {
      author.files += row.files;
      author.countedFiles += 1;
      author.filesCapped ||= row.filesCapped;
    }
    authors.set(row.authorKey, author);
  }
  return [...authors.values()];
}

export function sortRequests(rows: RequestRow[], sort: RequestSort) {
  const value = (row: RequestRow) =>
    sort === 'files' ? (row.files ?? -1) : (row.duration ?? -1);
  return [...rows].sort(
    (a, b) =>
      (sort === 'recent' ? 0 : value(b) - value(a)) ||
      b.mergedAt - a.mergedAt ||
      b.request.iid - a.request.iid,
  );
}

export function activityBuckets(
  start: number,
  days: number,
  grouping: Grouping,
  commits: GitLabCommitDC[],
  requests: RequestRow[],
) {
  const duration = (grouping === 'day' ? 1 : 7) * DAY;
  const end = start + days * DAY;
  const buckets = Array.from(
    { length: Math.ceil((end - start) / duration) },
    (_, i) => ({
      start: start + i * duration,
      end: Math.min(end, start + (i + 1) * duration) - 1,
      commits: 0,
      mergeRequests: 0,
    }),
  );
  const bucketFor = (time: number) =>
    time >= start && time < end
      ? buckets[Math.floor((time - start) / duration)]
      : undefined;
  for (const commit of commits) {
    const bucket = bucketFor(Date.parse(commit.committed_date));
    if (bucket) bucket.commits += 1;
  }
  for (const row of requests) {
    const bucket = bucketFor(row.mergedAt);
    if (bucket) bucket.mergeRequests += 1;
  }
  return buckets;
}
