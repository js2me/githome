import type {
  GitLabCommitDC,
  GitLabDiscussionDC,
  GitLabJobDC,
  GitLabMergeRequestDC,
  GitLabPipelineDC,
} from '../../data-contracts';

// The two transports run this same read-only request sequence. On Android it also
// runs when the WebView is suspended. Tokens never enter the sequence or its state.
export interface GitLabPage {
  data: unknown;
  missing?: boolean;
  unavailable?: boolean;
  next?: boolean;
  time?: number;
}

export type Read<T> = Generator<string, T, GitLabPage>;

export type NotificationCommit = Partial<
  Pick<GitLabCommitDC, 'id' | 'title' | 'message'>
>;

export interface NotificationPipeline extends GitLabPipelineDC {
  tag?: boolean;
  commit?: NotificationCommit;
}
type Query = Record<string, string | number | boolean | undefined>;

function* list<T extends { id: number | string }>(
  path: string,
  query: Query,
  firstOnly = false,
): Read<{ items: T[]; time: number; missing?: boolean }> {
  const params = Object.keys(query)
    .filter((key) => query[key] !== undefined)
    .map((key) => `${key}=${encodeURIComponent(String(query[key]))}`);
  const items: T[] = [];
  const seen = new Set<string | number>();
  let time = Date.now();
  for (let page = 1; ; page++) {
    const result = yield path +
      '?' +
      params.concat('per_page=100', `page=${page}`).join('&');
    if (result.missing) return { items: [], time, missing: true };
    if (page === 1 && result.time) time = result.time;
    const batch = result.data as T[];
    if (!Array.isArray(batch)) throw new Error('Invalid GitLab list');
    const start = items.length;
    for (const item of batch) {
      if (!item?.id) throw new Error('Missing GitLab ID');
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      items.push(item);
    }
    if (batch.length && start === items.length)
      throw new Error('Repeated GitLab page');
    if (firstOnly || !(result.next ?? batch.length >= 100))
      return { items, time };
    if (!batch.length) throw new Error('Missing GitLab page');
  }
}

export function* notificationUser(): Read<number> {
  const { data } = yield '/user';
  const id = (data as { id: number }).id;
  if (!Number.isSafeInteger(id) || id <= 0)
    throw new Error('Invalid GitLab user');
  return id;
}

function after(time?: number) {
  // HTTP Date has one-second precision. Re-read the boundary and compare by ID.
  return time ? new Date(time - 2000).toISOString() : undefined;
}

export function notificationRequests(
  projectId: number,
  since?: number,
  mine = false,
) {
  return list<GitLabMergeRequestDC>(
    `/projects/${projectId}/merge_requests`,
    {
      scope: mine ? 'created_by_me' : 'all',
      state: 'all',
      order_by: 'updated_at',
      sort: 'desc',
      updated_after: after(since),
    },
    !since,
  );
}

export function notificationPipelines(
  projectId: number,
  since?: number,
  ref?: string,
) {
  return list<NotificationPipeline>(
    `/projects/${projectId}/pipelines`,
    {
      ref,
      order_by: 'updated_at',
      sort: 'desc',
      updated_after: after(since),
    },
    !since,
  );
}

export function notificationJobs(projectId: number, pipelineId: number) {
  return list<GitLabJobDC & { commit?: NotificationCommit }>(
    `/projects/${projectId}/pipelines/${pipelineId}/jobs`,
    { include_retried: true },
  );
}

export function* notificationCommit(
  projectId: number,
  sha: string,
): Read<GitLabPage> {
  return yield `/projects/${projectId}/repository/commits/${sha}?stats=false`;
}

export function* notificationTag(
  projectId: number,
  pipelineId: number,
): Read<boolean | undefined> {
  const result = yield `/projects/${projectId}/pipelines/${pipelineId}`;
  if (result.missing) return undefined;
  const run = result.data as NotificationPipeline;
  if (run?.id !== pipelineId || typeof run.tag !== 'boolean')
    throw new Error('Invalid pipeline');
  return run.tag;
}

export function notificationDiscussions(projectId: number, iid: number) {
  return list<GitLabDiscussionDC>(
    `/projects/${projectId}/merge_requests/${iid}/discussions`,
    {},
  );
}
