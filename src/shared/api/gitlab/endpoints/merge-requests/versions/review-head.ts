import { hashKey } from '@tanstack/query-core';
import type { GitLabMergeRequestDC } from '../../../data-contracts';

export function isReviewHead(value: unknown): value is string {
  return (
    typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value)
  );
}

export function reviewRevision(
  mr: GitLabMergeRequestDC | null,
  allowDraft = false,
) {
  const refs = mr?.diff_refs;
  if (
    mr?.state !== 'opened' ||
    (!allowDraft && (mr.draft || mr.work_in_progress)) ||
    mr.rebase_in_progress ||
    !refs ||
    !isReviewHead(refs.head_sha) ||
    mr.sha !== refs.head_sha ||
    !refs.base_sha ||
    !refs.start_sha
  )
    return;
  return hashKey([
    mr.id,
    mr.iid,
    mr.project_id,
    mr.source_project_id,
    mr.source_branch,
    mr.target_branch,
    !!(mr.draft || mr.work_in_progress),
    mr.sha,
    refs.base_sha,
    refs.start_sha,
  ]);
}
