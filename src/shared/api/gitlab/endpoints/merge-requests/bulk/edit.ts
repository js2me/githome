import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  GitLabApiError,
  gitlabFetch,
  gitlabPost,
  gitlabPut,
} from '../../../client';
import type {
  GitLabMergeRequestDC,
  GitLabProjectDC,
  GitLabProjectLabelDC,
} from '../../../data-contracts';
import { getProject } from '../../projects/get-project';
import { getMergeRequestDetail } from '../get-merge-request-detail';
import { getMergeRequestMetadata } from '../metadata/get-metadata';

export interface BulkScope {
  project: GitLabProjectDC;
  connection: GitLabConnection;
}

export interface BulkFields {
  state_event?: 'close' | 'reopen';
  assignee_ids?: number[];
  reviewer_ids?: number[];
  milestone_id?: number;
  add_labels?: string;
  remove_labels?: string;
}

export class BulkBlocked extends Error {
  constructor(
    readonly reason:
      | 'denied'
      | 'stale'
      | 'unsupported'
      | 'labelChanged'
      | 'scopeConflict',
  ) {
    super(reason);
  }
}

// REST add_labels also creates unknown labels. Verify the original IDs and
// titles again before each write so an archived or renamed label is not recreated.
export async function checkBulkLabels(
  { connection, project }: BulkScope,
  labels: { id: string; name: string }[],
  signal: AbortSignal,
) {
  for (const expected of labels) {
    signal.throwIfAborted();
    if (!/^[1-9][0-9]*$/.test(expected.id))
      throw new BulkBlocked('labelChanged');
    const response = await gitlabFetch(
      connection,
      `/projects/${project.id}/labels/${expected.id}?include_ancestor_groups=true`,
      signal,
      { cache: 'no-store' },
    ).catch((error) => {
      if (error instanceof GitLabApiError && error.status === 404)
        throw new BulkBlocked('labelChanged');
      throw error;
    });
    const actual = (await response.json()) as GitLabProjectLabelDC;
    if (
      String(actual?.id) !== expected.id ||
      actual.name !== expected.name ||
      actual.archived
    )
      throw new BulkBlocked('labelChanged');
  }
}

export function sameRequest(
  row: GitLabMergeRequestDC,
  expected: GitLabMergeRequestDC,
  projectId: number,
) {
  return (
    row?.id === expected.id &&
    row.iid === expected.iid &&
    row.project_id === projectId &&
    (expected.project_id == null || expected.project_id === projectId)
  );
}

export function revision(mr: GitLabMergeRequestDC) {
  return JSON.stringify([
    mr.updated_at,
    mr.sha,
    mr.title,
    mr.source_branch,
    mr.target_branch,
    mr.state,
    mr.labels?.slice().sort(),
    mr.assignees?.map((user) => user.id).sort(),
    mr.reviewers?.map((user) => user.id).sort(),
    mr.milestone?.id,
    mr.subscribed,
  ]);
}

export async function readBulkRequest(
  { project, connection }: BulkScope,
  expected: GitLabMergeRequestDC,
  signal: AbortSignal,
  verified: boolean,
) {
  signal.throwIfAborted();
  const [fresh, mr, permission] = await Promise.all([
    getProject(connection, project.id, signal, 'no-store'),
    getMergeRequestDetail(connection, project, expected.iid, signal),
    getMergeRequestMetadata(
      connection,
      project.path_with_namespace,
      expected.iid,
      signal,
    ),
  ]);
  signal.throwIfAborted();
  if (
    fresh.id !== project.id ||
    fresh.path_with_namespace !== project.path_with_namespace ||
    !sameRequest(mr, expected, project.id) ||
    !mr.updated_at ||
    mr.updated_at !== expected.updated_at ||
    mr.title !== expected.title ||
    mr.state !== expected.state ||
    (expected.sha && mr.sha !== expected.sha) ||
    (verified && revision(mr) !== revision(expected))
  )
    throw new BulkBlocked('stale');
  const level = Math.max(
    fresh.permissions?.project_access?.access_level ?? 0,
    fresh.permissions?.group_access?.access_level ?? 0,
  );
  if (
    fresh.archived ||
    fresh.marked_for_deletion_at ||
    fresh.marked_for_deletion_on ||
    fresh.merge_requests_enabled === false ||
    fresh.merge_requests_access_level === 'disabled' ||
    fresh.repository_access_level === 'disabled' ||
    permission.canUpdate !== true ||
    permission.canManage === false ||
    (level < 30 &&
      !permission.isAdministrator &&
      (level > 0 || permission.canManage !== true))
  )
    throw new BulkBlocked('denied');
  return mr;
}

export const writeBulkFields = (
  { connection, project }: BulkScope,
  iid: number,
  fields: BulkFields,
  signal: AbortSignal,
) =>
  gitlabPut<GitLabMergeRequestDC>(
    connection,
    `/projects/${project.id}/merge_requests/${iid}`,
    fields,
    signal,
  );

export const writeBulkSubscription = (
  { connection, project }: BulkScope,
  iid: number,
  subscribe: boolean,
  signal: AbortSignal,
) =>
  gitlabPost<GitLabMergeRequestDC>(
    connection,
    `/projects/${project.id}/merge_requests/${iid}/${subscribe ? 'subscribe' : 'unsubscribe'}`,
    {},
    signal,
  );
