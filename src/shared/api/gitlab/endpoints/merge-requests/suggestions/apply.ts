import type {
  ReviewDiscussion,
  ReviewNote,
  ReviewSuggestion,
} from '@/shared/api/forge/review-contracts';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabRequestHeaders,
  fetchGitlabJson,
  GitLabApiError,
  resolveGitlabRequestUrl,
} from '../../../client';
import type { GitLabMergeRequestDC } from '../../../data-contracts';
import { checkBranch } from '../../protection/rules';
import { getMergeRequestDetail } from '../get-merge-request-detail';
import {
  canApplySuggestion,
  collectSuggestions,
  hasSuggestionOverlap,
  type SuggestedChange,
  sameContent,
  sameSuggestion,
  snapshotSuggestion,
} from './list';

type Failure =
  | 'suggestions.changed'
  | 'suggestions.overlap'
  | 'suggestions.forbidden'
  | 'suggestions.checkFailed'
  | 'suggestions.applyFailed'
  | 'suggestions.uncertain';

export class SuggestionError extends LocalizedError {
  readonly uncertain: boolean;
  constructor(key: Failure) {
    super(key);
    this.uncertain = key === 'suggestions.uncertain';
  }
}

const changed = () => new SuggestionError('suggestions.changed');

function failure(error: unknown, writing: boolean) {
  if (error instanceof SuggestionError) return error;
  if (error instanceof GitLabApiError) {
    if (error.status === 401 || error.status === 403)
      return new SuggestionError('suggestions.forbidden');
    if (error.status === 404 || error.status === 409) return changed();
    if (writing && [400, 405, 413, 415, 422, 429].includes(error.status))
      return new SuggestionError('suggestions.applyFailed');
  }
  return new SuggestionError(
    writing ? 'suggestions.uncertain' : 'suggestions.checkFailed',
  );
}

type MergeRequest = GitLabMergeRequestDC & { target_project_id?: number };
type NoteIdentity = ReviewNote & {
  project_id?: number;
  noteable_id?: number;
  noteable_iid?: number;
  noteable_type?: string;
};

function sameTarget(a: MergeRequest, b: MergeRequest) {
  return (
    a.id === b?.id &&
    a.iid === b.iid &&
    a.state === b.state &&
    a.project_id === b.project_id &&
    (a.target_project_id ?? a.project_id) === b.project_id &&
    (b.target_project_id ?? b.project_id) === a.project_id &&
    a.source_project_id === b.source_project_id &&
    a.source_branch === b.source_branch &&
    a.target_branch === b.target_branch &&
    a.sha === b.sha &&
    a.diff_refs?.head_sha === b.diff_refs?.head_sha &&
    a.diff_refs?.base_sha === b.diff_refs?.base_sha &&
    a.diff_refs?.start_sha === b.diff_refs?.start_sha
  );
}

function belongsTo(note: NoteIdentity, mr: MergeRequest) {
  return (
    (note.project_id === undefined || note.project_id === mr.project_id) &&
    (note.noteable_id === undefined || note.noteable_id === mr.id) &&
    (note.noteable_iid === undefined || note.noteable_iid === mr.iid) &&
    (note.noteable_type === undefined || note.noteable_type === 'MergeRequest')
  );
}

async function verifyDiscussions(
  connection: GitLabConnection,
  mr: MergeRequest,
  items: SuggestedChange[],
  signal: AbortSignal,
) {
  const groups = new Map<string, SuggestedChange[]>();
  for (const item of items) {
    const group = groups.get(item.discussionId) ?? [];
    if (!group.length) groups.set(item.discussionId, group);
    group.push(item);
  }
  const path = `/projects/${mr.project_id}/merge_requests/${mr.iid}/discussions/`;
  const entries = [...groups];
  for (let i = 0; i < entries.length; i += 6) {
    signal.throwIfAborted();
    await Promise.all(
      entries.slice(i, i + 6).map(async ([id, selected]) => {
        const thread = await fetchGitlabJson<ReviewDiscussion>(
          connection,
          path + encodeURIComponent(id),
          {
            signal,
            cache: 'no-store',
          },
        );
        if (thread?.id !== id || !Array.isArray(thread.notes)) throw changed();
        const fresh = new Map(
          collectSuggestions([thread]).map((item) => [item.id, item]),
        );
        for (const item of selected) {
          const notes = thread.notes.filter((note) => note?.id === item.noteId);
          const current = fresh.get(item.id);
          if (
            notes.length !== 1 ||
            !belongsTo(notes[0], mr) ||
            !current ||
            !sameSuggestion(item, current) ||
            !canApplySuggestion(current, mr)
          )
            throw changed();
        }
      }),
    );
  }
}

// GitLab's policy checks read access to the note on the target project and
// push access to the actual source branch, which can belong to a fork.
async function preflight(
  connection: GitLabConnection,
  projectId: number,
  mr: MergeRequest,
  items: SuggestedChange[],
  signal: AbortSignal,
) {
  const sourceId = mr.source_project_id;
  if (!sourceId) throw changed();
  await verifyDiscussions(connection, mr, items, signal);
  signal.throwIfAborted();
  const [current, branch] = await Promise.all([
    getMergeRequestDetail(connection, projectId, mr.iid, signal),
    checkBranch({ connection, projectId: sourceId }, mr.source_branch, signal),
  ]);
  if (
    !sameTarget(mr, current) ||
    current.rebase_in_progress ||
    branch?.name !== mr.source_branch ||
    branch.commit?.id !== mr.sha
  )
    throw changed();
  if (branch.can_push !== true)
    throw new SuggestionError('suggestions.forbidden');
}

function confirmed(items: SuggestedChange[], payload: unknown) {
  const results: ReviewSuggestion[] =
    items.length === 1
      ? [payload as ReviewSuggestion]
      : Array.isArray(payload)
        ? payload
        : [];
  if (results.length !== items.length) return false;
  const requested = new Map(items.map((item) => [item.id, item]));
  for (const result of results) {
    const item = requested.get(result?.id);
    if (
      !item ||
      result.applied !== true ||
      result.appliable !== false ||
      !sameContent(item, result)
    )
      return false;
    requested.delete(item.id);
  }
  return requested.size === 0;
}

async function submit(
  connection: GitLabConnection,
  items: SuggestedChange[],
  message: string,
  signal: AbortSignal,
) {
  const single = items.length === 1;
  const endpoint = single ? `${items[0].id}/apply` : 'batch_apply';
  // Keep the Response: even a 2xx status without the documented 200 payload
  // cannot establish whether a commit was created. Never retry this write.
  const response = await fetch(
    resolveGitlabRequestUrl(
      connection.gitlabUrl,
      `/api/v4/suggestions/${endpoint}`,
    ),
    {
      method: 'PUT',
      cache: 'no-store',
      redirect: 'error',
      signal,
      headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
        'PRIVATE-TOKEN': connection.gitToken,
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({
        ids: single ? undefined : items.map((item) => item.id),
        commit_message: message.trim() ? message : undefined,
      }),
    },
  );
  if (!response.ok) throw new GitLabApiError(response.status);
  if (response.status !== 200 || !confirmed(items, await response.json()))
    throw new SuggestionError('suggestions.uncertain');
}

export async function applySuggestions(
  connection: GitLabConnection,
  projectId: number,
  mr: GitLabMergeRequestDC,
  items: readonly SuggestedChange[],
  commitMessage: string,
  signal: AbortSignal,
): Promise<void> {
  if (
    (connection.provider && connection.provider !== 'gitlab') ||
    projectId !== mr?.project_id ||
    !items.length ||
    typeof commitMessage !== 'string' ||
    items.some((item) => !canApplySuggestion(item, mr))
  )
    throw changed();
  if (hasSuggestionOverlap(items))
    throw new SuggestionError('suggestions.overlap');
  // Capture the confirmed values before awaiting any network reads.
  const source = { ...mr, diff_refs: { ...mr.diff_refs } };
  const selected = items.map(snapshotSuggestion);
  const account = { ...connection };
  try {
    await preflight(account, projectId, source, selected, signal);
    signal.throwIfAborted();
    if (
      account.id !== connection.id ||
      account.provider !== connection.provider ||
      account.gitlabUrl !== connection.gitlabUrl ||
      account.credentialsRevision !== connection.credentialsRevision ||
      account.gitToken !== connection.gitToken ||
      !sameTarget(source, mr) ||
      mr.rebase_in_progress ||
      items.length !== selected.length ||
      selected.some((item, i) => !sameSuggestion(item, items[i]))
    )
      throw changed();
  } catch (error) {
    throw failure(error, false);
  }
  try {
    await submit(account, selected, commitMessage, signal);
  } catch (error) {
    throw failure(error, true);
  }
}
