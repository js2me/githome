import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { validBranchRuleName } from '@/shared/lib/gitlab/protection/patterns';
import { matchesRefPattern } from '@/shared/lib/gitlab/ref-pattern';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';

export interface TargetProject {
  connection: GitLabConnection;
  projectId: number;
  projectPath: string;
}
export interface TargetRule {
  id: string;
  name: string;
  targetBranch: string;
}
export interface TargetRules {
  projectId: number;
  projectPath: string;
  actor: string;
  editable: boolean;
  rules: TargetRule[];
}
export type TargetChange =
  | { type: 'create'; name: string; targetBranch: string }
  | { type: 'delete'; id: string };

export const changed = () => new LocalizedError('targetRules.changed');
export const unavailable = () => new LocalizedError('targetRules.unavailable');

export function validTargetName(name: string) {
  return /^[A-Za-z0-9/._*-]+$/.test(name) && !name.includes('../');
}

export function validDestination(name: string) {
  return (
    !name.includes('*') &&
    Array.from(name).length <= 255 &&
    validBranchRuleName(name)
  );
}

export function readRule(rule: TargetRule | null | undefined): TargetRule {
  if (
    !rule ||
    typeof rule.id !== 'string' ||
    !/^gid:\/\/gitlab\/Projects::TargetBranchRule\/[1-9]\d*$/.test(rule.id) ||
    typeof rule.name !== 'string' ||
    !validTargetName(rule.name) ||
    typeof rule.targetBranch !== 'string' ||
    !rule.targetBranch
  )
    throw changed();
  return { id: rule.id, name: rule.name, targetBranch: rule.targetBranch };
}

export function targetForSource(rules: readonly TargetRule[], source: string) {
  return source
    ? rules.find((rule) => matchesRefPattern(source, rule.name))
    : undefined;
}
