import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';

export type Scope = {
  connection: GitLabConnection;
  projectId: number;
  projectPath: string;
  iid: number;
  id: number;
  sha?: string;
  source: string;
  target: string;
};
export type Approver = {
  id: number;
  name: string;
  path: string;
  kind: 'user' | 'group';
};
export interface Fields {
  name: string;
  required: number;
  members: Approver[];
}
export interface Rule extends Fields {
  id: number;
  kind: string;
  origin: 'project' | 'local' | 'system';
  hidden: boolean;
  editable: boolean;
  projectMinimum?: number;
  approved?: boolean;
  count: number;
  eligible: Approver[];
  by: Approver[];
  invalid: boolean;
  section?: string;
}
export interface Report {
  overwritten: boolean;
  licensed: boolean;
  multiple: boolean;
  available: boolean;
  verified: boolean;
  approved?: boolean;
  left?: number;
  required?: number;
  approvedBy: Approver[];
  rules: Rule[];
}
export interface Access {
  actor: string;
  level: number;
  author?: number;
  admin: boolean;
  allowAuthor: boolean;
  restrictCommitters: boolean;
  add: boolean;
  editable: number[];
}
export interface Management {
  report: Report;
  access: Access;
}
export type Operation =
  | { kind: 'create'; fields: Fields; confirm: boolean }
  | { kind: 'edit'; id: number; fields: Fields; confirm: boolean }
  | { kind: 'delete'; id: number; confirmation: string };

export const positive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
export const count = (value: unknown): value is number =>
  value === 0 || positive(value);
export const changed = () => new LocalizedError('approvalRules.changed');
export const denied = () => new LocalizedError('approvalRules.denied');
export const uncertain = () => new LocalizedError('approvalRules.uncertain');

export function endpoints(scope: Scope) {
  if (
    !positive(scope.projectId) ||
    !positive(scope.iid) ||
    !positive(scope.id) ||
    !scope.projectPath ||
    (scope.connection.provider && scope.connection.provider !== 'gitlab')
  )
    throw changed();
  const project = `/projects/${scope.projectId}`;
  const request = `${project}/merge_requests/${scope.iid}`;
  return {
    project,
    request,
    rules: `${request}/approval_rules`,
    state: `${request}/approval_state`,
    approvals: `${request}/approvals`,
  };
}

export const memberKey = (member: Approver) => `${member.kind}:${member.id}`;
export const sameFields = (a: Fields, b: Fields) =>
  a.name === b.name &&
  a.required === b.required &&
  a.members.length === b.members.length &&
  a.members.map(memberKey).sort().join(',') ===
    b.members.map(memberKey).sort().join(',');
