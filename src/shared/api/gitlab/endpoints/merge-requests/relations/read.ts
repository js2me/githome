import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { GitLabUserDC } from '../../../data-contracts';
import { fetchPaginatedItems } from '../../../fetch-paginated-items';

export interface RelationTarget {
  connection: GitLabConnection;
  projectId: number;
  iid: number;
}

export type RelatedIssue =
  | {
      kind: 'gitlab';
      id: number;
      iid: number;
      projectId: number;
      title: string;
      state: 'opened' | 'closed';
      confidential: boolean;
      fullReference?: string;
    }
  | { kind: 'external'; id: string; title: string };

interface IssueResponse {
  id: number | string;
  iid?: number;
  project_id?: number;
  title: string;
  state?: string;
  confidential?: boolean;
  references?: { full?: string };
}

function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

const invalid = () => new LocalizedError('gitlab.gitlabReturnedAnInvalidList');

function list<T extends { id: number | string }>(
  { connection, projectId, iid }: RelationTarget,
  resource: 'participants' | 'closes_issues' | 'related_issues',
  signal: AbortSignal,
) {
  if (!positive(projectId) || !positive(iid)) throw invalid();
  return fetchPaginatedItems<T>(
    connection,
    `/projects/${projectId}/merge_requests/${iid}/${resource}`,
    {},
    signal,
    undefined,
    'no-store',
  );
}

function readIssue(row: IssueResponse): RelatedIssue {
  const { id, iid, project_id, state, title } = row;
  if (typeof title !== 'string' || !title.trim()) throw invalid();
  // An external tracker such as Jira returns just an opaque ID and title.
  if (
    iid == null &&
    project_id == null &&
    (positive(id) || (typeof id === 'string' && id.trim()))
  )
    return { kind: 'external', id: String(id).trim(), title };
  if (
    !positive(id) ||
    !positive(iid) ||
    !positive(project_id) ||
    (state !== 'opened' && state !== 'closed')
  )
    throw invalid();
  const full = row.references?.full;
  return {
    kind: 'gitlab',
    id,
    iid,
    projectId: project_id,
    state,
    title,
    confidential: row.confidential === true,
    fullReference:
      typeof full === 'string' &&
      full.endsWith(`#${iid}`) &&
      /^[\w.-]+(?:\/[\w.-]+)+#\d+$/.test(full)
        ? full
        : undefined,
  };
}

export async function relatedIssues(
  target: RelationTarget,
  signal: AbortSignal,
) {
  const load = async (resource: 'closes_issues' | 'related_issues') =>
    (await list<IssueResponse>(target, resource, signal)).map(readIssue);
  // These APIs can have different permissions and rate limits. Keep the
  // authorized subset without claiming that a missing list is empty.
  const [closing, related] = await Promise.allSettled([
    load('closes_issues'),
    load('related_issues'),
  ]);
  signal.throwIfAborted();
  if (closing.status === 'rejected' && related.status === 'rejected')
    throw closing.reason;
  const issues = new Map<string, { issue: RelatedIssue; closing: boolean }>();
  for (const result of [closing, related]) {
    if (result.status !== 'fulfilled') continue;
    for (const issue of result.value) {
      const key = `${issue.kind}:${issue.id}`;
      if (!issues.has(key))
        issues.set(key, { issue, closing: result === closing });
    }
  }
  return {
    items: [...issues.values()],
    missing:
      closing.status === 'rejected'
        ? 'closing'
        : related.status === 'rejected'
          ? 'related'
          : undefined,
  } as const;
}

export async function participants(
  target: RelationTarget,
  signal: AbortSignal,
) {
  const users = await list<GitLabUserDC>(target, 'participants', signal);
  signal.throwIfAborted();
  return users.map(({ id, name, username, avatar_url }) => {
    if (
      !positive(id) ||
      typeof name !== 'string' ||
      !name.trim() ||
      typeof username !== 'string' ||
      !username.trim()
    )
      throw invalid();
    return {
      id,
      name,
      username,
      avatar_url: typeof avatar_url === 'string' ? avatar_url : undefined,
    };
  });
}
