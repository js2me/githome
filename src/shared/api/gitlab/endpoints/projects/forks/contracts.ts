import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { validBranchRuleName } from '@/shared/lib/gitlab/protection/patterns';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { GitLabVisibility } from '../../../data-contracts';

export interface ProjectRef {
  id: number;
  fullPath: string;
}
export interface ForkScope extends ProjectRef {
  connection: GitLabConnection;
}
export interface ForkItem extends ProjectRef {
  visibility?: GitLabVisibility;
  archived: boolean;
  lastActivity?: string;
  stars?: number;
  status?: string;
}
export interface Comparison {
  sourceBranch: string;
  sourceSha: string;
  targetSha: string;
  canPush: boolean;
  protected: boolean;
  ahead: number;
  behind: number;
  isSyncing: boolean;
  hasConflicts: boolean;
}
export interface ForkReport {
  key: string;
  actor: string;
  active: boolean;
  status: string;
  count?: number;
  owner: boolean;
  administrator: boolean;
  manage: boolean;
  remove: boolean;
  forked: boolean;
  targetSelf?: boolean;
  effectiveTargetId?: number;
  source?: ProjectRef;
  branch?: string;
  comparison?: Comparison;
}
export interface LinkSource extends ProjectRef {
  visibility: GitLabVisibility;
}
export type ForkChange =
  | { type: 'sync'; confirmed: boolean }
  | { type: 'default'; self: boolean; confirmed: boolean }
  | { type: 'detach'; confirmation: string }
  | { type: 'link'; source: LinkSource; confirmation: string };

export const denied = () => new LocalizedError('forks.denied');
export const changed = () => new LocalizedError('forks.changed');
export const uncertain = () => new LocalizedError('forks.uncertain');

export function scopeKey({ connection, id, fullPath }: ForkScope) {
  return JSON.stringify([
    connection.id,
    connection.gitlabUrl,
    connection.credentialsRevision,
    id,
    fullPath,
  ]);
}
export function validId(id: unknown): id is number {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0;
}
export function idFrom(value?: string) {
  const id = Number(
    /^gid:\/\/gitlab\/Project\/([1-9]\d*)$/.exec(value ?? '')?.[1],
  );
  return validId(id) ? id : undefined;
}
export function validPath(path: unknown): path is string {
  return (
    typeof path === 'string' &&
    path.includes('/') &&
    path
      .split('/')
      .every(
        (item) => /^[A-Za-z0-9_][\w.-]*$/.test(item) && !item.endsWith('.'),
      )
  );
}
export function validBranch(name: unknown): name is string {
  return (
    typeof name === 'string' && !name.includes('*') && validBranchRuleName(name)
  );
}
export function isCount(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
}
export function ready(status?: string) {
  return status === 'none' || status === 'finished';
}
export function canSync(report: ForkReport) {
  const c = report.comparison;
  return (
    report.active &&
    !!report.source &&
    !!report.branch &&
    !!c &&
    c.canPush &&
    !c.isSyncing &&
    !c.hasConflicts &&
    c.behind > 0
  );
}
export function canDetach(report: ForkReport) {
  return (
    report.active &&
    report.forked &&
    !!report.source &&
    report.remove &&
    !report.comparison?.isSyncing
  );
}
export function canLink(report: ForkReport) {
  return (
    report.active &&
    !report.forked &&
    (report.owner || report.administrator) &&
    report.count === 0
  );
}
export function canChangeTarget(report: ForkReport) {
  return (
    report.active &&
    report.forked &&
    !!report.source &&
    report.manage &&
    typeof report.targetSelf === 'boolean'
  );
}
