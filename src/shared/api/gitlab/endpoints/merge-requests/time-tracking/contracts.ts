import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { GitLabMergeRequestDC } from '../../../data-contracts';

export interface TimeScope {
  connection: GitLabConnection;
  projectId: number;
  path: string;
  iid: number;
  requestId: number;
  userId: number | null;
}

export interface TimeEntry {
  id: string;
  seconds: number;
  spentAt: string | null;
  summary: string;
  user: { id: string; username: string; name: string };
  canDelete: boolean;
  after: string | null;
}

export interface TimeStats
  extends NonNullable<GitLabMergeRequestDC['time_stats']> {
  time_estimate: number;
  total_time_spent: number;
}

export interface TimeReport {
  stats: TimeStats;
  updated: string;
  actor: number;
  canManage: boolean;
  canLog: boolean;
  entries?: TimeEntry[];
  next: string | null;
}

export type TimeAction =
  | { kind: 'log'; duration: string; summary: string; spentAt?: string }
  | { kind: 'estimate'; duration: string }
  | { kind: 'delete'; entry: TimeEntry }
  | { kind: 'resetEstimate' | 'resetSpent' };

export const stale = () => new LocalizedError('mrTime.changed');
export const invalid = () => new LocalizedError('mrTime.invalid');
export const denied = () => new LocalizedError('mrTime.denied');
export const uncertain = () => new LocalizedError('mrTime.uncertain');

export function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function timeStats(
  stats?: GitLabMergeRequestDC['time_stats'],
): TimeStats {
  const estimate = stats?.time_estimate;
  const spent = stats?.total_time_spent;
  if (
    !stats ||
    !(positive(estimate) || estimate === 0) ||
    // A negative adjustment can survive deletion of its original entry.
    typeof spent !== 'number' ||
    !Number.isSafeInteger(spent) ||
    [stats.human_time_estimate, stats.human_total_time_spent].some(
      (text) => text != null && typeof text !== 'string',
    )
  )
    throw invalid();
  return {
    time_estimate: estimate,
    total_time_spent: spent,
    human_time_estimate: stats.human_time_estimate ?? null,
    human_total_time_spent: stats.human_total_time_spent ?? null,
  };
}

export function timePath(scope: TimeScope) {
  if (
    !scope.path?.trim() ||
    ![scope.projectId, scope.requestId, scope.iid].every(positive)
  )
    throw stale();
  return `/projects/${scope.projectId}/merge_requests/${scope.iid}`;
}

export function globalId(
  kind: 'Timelog' | 'User' | 'MergeRequest' | 'Project',
  value: unknown,
) {
  if (typeof value !== 'string' && !positive(value)) throw invalid();
  const prefix = `gid://gitlab/${kind}/`;
  const raw = String(value);
  const id = raw.startsWith(prefix) ? raw.slice(prefix.length) : raw;
  if (!/^[1-9]\d*$/.test(id) || !positive(Number(id))) throw invalid();
  return prefix + id;
}

export function compatible(first: TimeReport, next: TimeReport) {
  return (
    first.actor === next.actor &&
    first.updated === next.updated &&
    first.stats.time_estimate === next.stats.time_estimate &&
    first.stats.total_time_spent === next.stats.total_time_spent &&
    first.canManage === next.canManage &&
    first.canLog === next.canLog &&
    !!first.entries === !!next.entries
  );
}
