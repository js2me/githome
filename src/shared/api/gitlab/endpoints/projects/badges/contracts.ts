import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { positive } from '../../merge-requests/approval-rules/contracts';
import type { PlanningAccess, PlanningScope } from '../planning/scope';

export interface BadgeFields {
  name: string;
  link: string;
  image: string;
}
export interface Preview {
  link: string;
  image: string;
}
export interface Badge {
  id: number;
  own: boolean;
  name: string;
  fields?: BadgeFields;
  preview?: Preview;
}
export interface BadgeReport {
  items: Badge[];
  access: PlanningAccess;
}
export type BadgeChange =
  | { type: 'save'; id?: number; fields: BadgeFields; confirmed: boolean }
  | { type: 'delete'; id: number; confirmation: string };

export const denied = () => new LocalizedError('badges.denied');
export const changed = () => new LocalizedError('badges.changed');
export const invalid = () => new LocalizedError('badges.invalid');
export const uncertain = () => new LocalizedError('badges.uncertain');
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
  return `/${scope.kind}/${scope.id}/badges`;
}
