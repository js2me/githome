import { fetchGitlabJson } from '@/shared/api/gitlab/client';
import type { GitLabIssue } from '@/shared/api/gitlab/endpoints/issues/contracts';
import { issuePath } from '@/shared/api/gitlab/endpoints/issues/issues';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { validBranchRuleName } from '@/shared/lib/gitlab/protection/patterns';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';

export type SourceKind = 'branches' | 'tags' | 'sha';
type Target = { connection: GitLabConnection; projectId: number };

export function validSource(kind: SourceKind, ref: string) {
  return kind === 'sha'
    ? isFullCommitSha(ref)
    : !ref.includes('*') && validBranchRuleName(ref);
}

export async function checkIssue(
  { connection, projectId }: Target,
  issue: GitLabIssue,
  signal: AbortSignal,
) {
  const current = await fetchGitlabJson<GitLabIssue>(
    connection,
    issuePath({ projectId, issueIid: issue.iid }),
    { signal, cache: 'no-store' },
  );
  if (
    current?.id !== issue.id ||
    current.iid !== issue.iid ||
    current.project_id !== projectId ||
    current.state !== 'opened' ||
    (current.issue_type ?? 'issue') !== (issue.issue_type ?? 'issue') ||
    current.confidential !== issue.confidential ||
    current.title !== issue.title
  )
    throw new LocalizedError('issueBranch.changed');
}

export async function sourceOptions(
  { connection, projectId }: Target,
  kind: SourceKind,
  search: string,
  signal: AbortSignal,
) {
  if (kind === 'sha') return [];
  const rows = await fetchGitlabJson<{ name: string }[]>(
    connection,
    `/projects/${projectId}/repository/${kind}`,
    {
      query: { per_page: 50, search: search || undefined },
      signal,
      cache: 'no-store',
    },
  );
  return rows.filter(
    (row) => typeof row?.name === 'string' && validSource(kind, row.name),
  );
}

export async function resolveIssueSource(
  { connection, projectId }: Target,
  kind: SourceKind,
  ref: string,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (!validSource(kind, ref))
    throw new LocalizedError('commits.invalidTarget');
  if (kind === 'sha') return ref.toLowerCase();
  const source = await fetchGitlabJson<{
    name: string;
    commit?: { id: string };
  }>(
    connection,
    `/projects/${projectId}/repository/${kind}/${encodeURIComponent(ref)}`,
    { signal, cache: 'no-store' },
  );
  const sha = source?.commit?.id;
  if (source?.name !== ref || !sha || !isFullCommitSha(sha))
    throw new LocalizedError('commits.invalidTarget');
  return sha;
}
