import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  isDiscussionResolvable,
  isDiscussionResolved,
} from '@/shared/lib/gitlab/discussions/diff-discussions';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  GitLabApiError,
  GitLabGraphqlError,
  gitlabGraphql,
} from '../../../../client';
import type {
  GitLabMergeRequestDiscussionSummary,
  GitLabMergeRequestStatus,
  GitLabProjectDC,
} from '../../../../data-contracts';
import { getMergeRequestStatuses } from '../../metadata/get-merge-request-statuses';
import { getMergeRequestDiscussions } from './get-merge-request-discussions';

type SummariesByIid = Partial<
  Record<number, GitLabMergeRequestDiscussionSummary>
>;
type StatusesByIid = Partial<Record<number, GitLabMergeRequestStatus>>;
type Project = Pick<GitLabProjectDC, 'id'> & { path_with_namespace?: string };

interface CountNode {
  iid: string;
  state?: string;
  draft?: boolean;
  detailedMergeStatus?: string | null;
  resolvableDiscussionsCount: number | null;
  resolvedDiscussionsCount: number | null;
}

interface CountsResponse {
  project: {
    mergeRequests: {
      nodes: (CountNode | null)[];
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
    } | null;
  } | null;
}

const countsQuery = (includeStatus: boolean) => `
  query MergeRequestDiscussionSummaries($projectPath: ID!, $iids: [String!]!, $first: Int!, $after: String) {
    project(fullPath: $projectPath) {
      mergeRequests(iids: $iids, first: $first, after: $after) {
        nodes {
          iid resolvableDiscussionsCount resolvedDiscussionsCount
          ${includeStatus ? 'state draft detailedMergeStatus' : ''}
        }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
`;

const unsupportedConnections = new WeakSet<GitLabConnection>();
const unsupportedStatus = new WeakSet<GitLabConnection>();
const countFields = new Set([
  'resolvableDiscussionsCount',
  'resolvedDiscussionsCount',
]);
const statusFields = new Set(['state', 'draft', 'detailedMergeStatus']);
const missingFieldMessage =
  /^(?:Field ['"](\w+)['"] doesn't exist on type|Cannot query field ['"](\w+)['"] on type) ['"]MergeRequest['"]/;

const fieldsUnsupported = (error: unknown, fields: Set<string>) =>
  error instanceof GitLabGraphqlError &&
  error.errors.every(({ extensions, message }) => {
    if (extensions?.code === 'undefinedField' && extensions.fieldName) {
      return (
        extensions.typeName === 'MergeRequest' &&
        fields.has(extensions.fieldName)
      );
    }
    const match = missingFieldMessage.exec(message);
    return Boolean(match && fields.has(match[1] || match[2]));
  });

const loadCountPage = async (
  connection: GitLabConnection,
  projectPath: string,
  iids: number[],
  summaries: SummariesByIid,
  statuses: StatusesByIid | undefined,
  signal?: AbortSignal,
) => {
  const ids = iids.map(String);
  const cursors = new Set<string>();
  let after: string | null = null;

  while (true) {
    signal?.throwIfAborted();
    const data: CountsResponse = await gitlabGraphql<CountsResponse>(
      connection,
      countsQuery(Boolean(statuses)),
      { projectPath, iids: ids, first: ids.length, after },
      signal,
    );
    const page = data.project?.mergeRequests;
    for (const node of page?.nodes ?? []) {
      if (!node || !ids.includes(node.iid)) continue;
      if (statuses && node.state && typeof node.draft === 'boolean') {
        statuses[Number(node.iid)] = {
          state: node.state.toLowerCase(),
          draft: node.draft,
          detailed_merge_status: node.detailedMergeStatus?.toLowerCase(),
        };
      }
      const total = node.resolvableDiscussionsCount;
      const resolved = node.resolvedDiscussionsCount;
      if (
        total != null &&
        resolved != null &&
        Number.isSafeInteger(total) &&
        Number.isSafeInteger(resolved) &&
        resolved >= 0 &&
        resolved <= total
      ) {
        summaries[Number(node.iid)] = { total, resolved };
      }
    }
    if (!page?.pageInfo?.hasNextPage) return;
    const cursor = page.pageInfo.endCursor;
    if (!cursor || cursors.has(cursor))
      throw new LocalizedError(
        'review.gitlabReturnedAnInvalidMergeRequestPage',
      );
    cursors.add(cursor);
    after = cursor;
  }
};

const loadRestSummary = async (
  connection: GitLabConnection,
  project: Pick<GitLabProjectDC, 'id'>,
  iid: number,
  signal?: AbortSignal,
): Promise<GitLabMergeRequestDiscussionSummary | undefined> => {
  try {
    const discussions = await getMergeRequestDiscussions(
      connection,
      project,
      iid,
      signal,
    );
    let total = 0;
    let resolved = 0;
    for (const discussion of discussions) {
      if (
        discussion.notes.some(
          (note) =>
            typeof note.resolvable !== 'boolean' ||
            (note.resolvable && typeof note.resolved !== 'boolean'),
        )
      )
        return undefined;
      if (!isDiscussionResolvable(discussion)) continue;
      total++;
      if (isDiscussionResolved(discussion)) resolved++;
    }
    return { total, resolved };
  } catch (error) {
    if (
      error instanceof GitLabApiError &&
      (error.status === 403 || error.status === 404)
    )
      return undefined;
    throw error;
  }
};

const loadSummaries = async (
  connection: GitLabConnection,
  project: Project,
  mergeRequestIids: readonly number[],
  signal?: AbortSignal,
  statuses?: StatusesByIid,
): Promise<SummariesByIid> => {
  signal?.throwIfAborted();
  const summaries: SummariesByIid = {};
  const iids = [...new Set(mergeRequestIids)];
  if (project.path_with_namespace && !unsupportedConnections.has(connection)) {
    try {
      for (let i = 0; i < iids.length; i += 100) {
        await loadCountPage(
          connection,
          project.path_with_namespace,
          iids.slice(i, i + 100),
          summaries,
          statuses,
          signal,
        );
      }
      signal?.throwIfAborted();
      return summaries;
    } catch (error) {
      if (statuses && fieldsUnsupported(error, statusFields)) {
        unsupportedStatus.add(connection);
        return loadSummaries(connection, project, iids, signal);
      }
      if (!fieldsUnsupported(error, countFields)) throw error;
      unsupportedConnections.add(connection);
    }
  }

  // REST also works by numeric ID when an inbox entry has no project path.
  const missing = iids.filter((iid) => !summaries[iid]);
  for (let i = 0; i < missing.length; i += 3) {
    signal?.throwIfAborted();
    await Promise.all(
      missing.slice(i, i + 3).map(async (iid) => {
        const summary = await loadRestSummary(connection, project, iid, signal);
        if (summary) summaries[iid] = summary;
      }),
    );
  }
  signal?.throwIfAborted();
  return summaries;
};

export const getMergeRequestDiscussionSummaries = (
  connection: GitLabConnection,
  project: Project,
  iids: readonly number[],
  signal?: AbortSignal,
) => loadSummaries(connection, project, iids, signal);

// The workspace needs the MR state as well as discussion counts. Read both
// in the same project query, including for tabs that have never been visited.
export async function getWorkspaceMergeRequestSummaries(
  connection: GitLabConnection,
  project: Project,
  iids: readonly number[],
  signal: AbortSignal,
) {
  const statuses: StatusesByIid = {};
  const discussions = await loadSummaries(
    connection,
    project,
    iids,
    signal,
    unsupportedStatus.has(connection) ? undefined : statuses,
  );
  if (
    !project.path_with_namespace ||
    unsupportedConnections.has(connection) ||
    unsupportedStatus.has(connection)
  ) {
    try {
      Object.assign(
        statuses,
        await getMergeRequestStatuses(connection, project.id, iids, signal),
      );
    } catch {
      signal.throwIfAborted();
    }
  }
  return { statuses, discussions };
}
