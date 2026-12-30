import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { positive } from '../../merge-requests/approval-rules/contracts';
import {
  type PlanningAccess,
  type PlanningScope,
  keyFor as planningKey,
} from '../planning/scope';

export type LabelScope = PlanningScope;
export type LabelAccess = PlanningAccess;
export interface LabelFields {
  name: string;
  color: string;
  description: string;
  archived: boolean;
  priority: number | null;
}
export interface Label extends LabelFields {
  id: number;
  own: boolean;
  subscribed?: boolean;
  issues?: number;
  closed?: number;
  merges?: number;
  locked?: boolean;
}
export interface LabelReport {
  access: LabelAccess;
  items: Label[];
}
export type LabelChange =
  | { type: 'save'; id?: number; fields: LabelFields }
  | { type: 'subscribe'; id: number; value: boolean }
  | { type: 'delete' | 'promote'; id: number; confirmation: string };

export const denied = () => new LocalizedError('resourceLabels.denied');
export const changed = () => new LocalizedError('resourceLabels.changed');
export const invalid = () => new LocalizedError('resourceLabels.invalid');
export const uncertain = () => new LocalizedError('resourceLabels.uncertain');
export const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
export function basePath(scope: LabelScope) {
  if (
    !positive(scope.id) ||
    !scope.fullPath ||
    !['projects', 'groups'].includes(scope.kind) ||
    (scope.connection.provider && scope.connection.provider !== 'gitlab')
  )
    throw denied();
  return `/${scope.kind}/${scope.id}/labels`;
}
export const keyFor = (scope: LabelScope) => planningKey(scope, 'labels');
