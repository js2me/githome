import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { positive } from '../../merge-requests/approval-rules/contracts';
import type { PlanningAccess, PlanningScope } from '../planning/scope';

export interface Dates {
  start: string;
  due: string;
}
export interface MilestoneFields extends Dates {
  title: string;
  description: string;
}
export interface Milestone extends MilestoneFields {
  id: number;
  iid: number;
  own: boolean;
  group?: number;
  state: 'active' | 'closed';
  updated: string;
  expired: boolean;
}
export type MilestoneAction = 'close' | 'activate' | 'delete' | 'promote';
export type MilestoneChange =
  | { type: 'save'; id?: number; fields: MilestoneFields }
  | { type: MilestoneAction; id: number; confirmation: string };
export interface MilestoneReport {
  access: PlanningAccess;
  items: Milestone[];
}
export const denied = () => new LocalizedError('milestones.denied');
export const changed = () => new LocalizedError('milestones.changed');
export const invalid = () => new LocalizedError('milestones.invalid');
export const duplicate = () => new LocalizedError('milestones.duplicate');
export const uncertain = () => new LocalizedError('milestones.uncertain');
export const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
export function basePath(scope: PlanningScope) {
  if (
    !positive(scope.id) ||
    !scope.fullPath ||
    !['projects', 'groups'].includes(scope.kind) ||
    (scope.connection.provider && scope.connection.provider !== 'gitlab')
  )
    throw denied();
  return `/${scope.kind}/${scope.id}/milestones`;
}
