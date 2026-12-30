import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type {
  GitLabMergeRequestDC,
  GitLabProjectDC,
} from '../../../data-contracts';
import { getMergeRequestDetail } from '../get-merge-request-detail';
import { reviewRevision } from '../versions/review-head';

export interface ReportProject extends GitLabProjectDC {
  merge_trains_enabled?: boolean;
  only_allow_merge_if_all_status_checks_passed?: boolean;
}

export interface ReportScope {
  connection: GitLabConnection;
  project: ReportProject;
  mr: GitLabMergeRequestDC;
}

export class ReportError extends LocalizedError {
  constructor(
    readonly reason: 'stale' | 'denied' | 'invalid' | 'uncertain' | 'changed',
  ) {
    super(`mrReports.${reason}`);
  }
}
export function developerAccess(project: ReportProject) {
  return (
    Math.max(
      project.permissions?.project_access?.access_level ?? 0,
      project.permissions?.group_access?.access_level ?? 0,
    ) >= 30
  );
}
export function writable(project: ReportProject) {
  return (
    !project.archived &&
    !project.marked_for_deletion_on &&
    !project.marked_for_deletion_at &&
    project.merge_requests_enabled !== false &&
    project.merge_requests_access_level !== 'disabled' &&
    project.repository_access_level !== 'disabled'
  );
}
export function checkId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
export async function verifyReportHead(
  { connection, project, mr }: ReportScope,
  signal: AbortSignal,
) {
  const expected = reviewRevision(mr, true);
  if (!expected || mr.project_id !== project.id) throw new ReportError('stale');
  signal.throwIfAborted();
  const latest = await getMergeRequestDetail(
    connection,
    project,
    mr.iid,
    signal,
  );
  signal.throwIfAborted();
  if (expected !== reviewRevision(latest, true)) throw new ReportError('stale');
  return latest;
}
