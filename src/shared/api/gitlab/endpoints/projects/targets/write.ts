import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabGraphql } from '../../../client';
import { checkBranch } from '../../protection/rules';
import { readTargetRules } from './read';
import {
  changed,
  readRule,
  type TargetChange,
  type TargetProject,
  type TargetRule,
  type TargetRules,
  unavailable,
  validDestination,
  validTargetName,
} from './rules';

const create = `mutation ProjectTargetBranchRuleCreate($input: ProjectTargetBranchRuleCreateInput!) {
  projectTargetBranchRuleCreate(input: $input) {
    errors targetBranchRule { id name targetBranch }
  }
}`;
const destroy = `mutation ProjectTargetBranchRuleDestroy($input: ProjectTargetBranchRuleDestroyInput!) {
  projectTargetBranchRuleDestroy(input: $input) { errors }
}`;

interface Mutation {
  projectTargetBranchRuleCreate?: {
    errors: string[];
    targetBranchRule?: TargetRule | null;
  };
  projectTargetBranchRuleDestroy?: { errors: string[] };
}

async function commit(
  scope: TargetProject,
  change: TargetChange,
  signal: AbortSignal,
) {
  const add = change.type === 'create';
  const input = add
    ? {
        projectId: `gid://gitlab/Project/${scope.projectId}`,
        name: change.name,
        targetBranch: change.targetBranch,
      }
    : { id: change.id };
  const data = await gitlabGraphql<Mutation>(
    scope.connection,
    add ? create : destroy,
    { input },
    signal,
  );
  const result = add
    ? data?.projectTargetBranchRuleCreate
    : data?.projectTargetBranchRuleDestroy;
  if (!result || !Array.isArray(result.errors)) throw changed();
  if (result.errors.length) throw new LocalizedError('targetRules.rejected');
  if (!add) return change.id;
  const created = readRule(
    data.projectTargetBranchRuleCreate?.targetBranchRule,
  );
  if (
    created.name !== change.name ||
    created.targetBranch !== change.targetBranch
  )
    throw changed();
  return created.id;
}

export async function changeTargetRule(
  scope: TargetProject,
  original: TargetRules,
  change: TargetChange,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (
    !original.editable ||
    original.projectId !== scope.projectId ||
    original.projectPath !== scope.projectPath
  )
    throw unavailable();
  if (change.type === 'create') {
    if (!validTargetName(change.name))
      throw new LocalizedError('targetRules.invalidName');
    if (original.rules.some((rule) => rule.name === change.name))
      throw new LocalizedError('targetRules.duplicate');
    if (!validDestination(change.targetBranch))
      throw new LocalizedError('targetRules.noBranch');
    const branch = await checkBranch(scope, change.targetBranch, signal);
    if (branch?.name !== change.targetBranch)
      throw new LocalizedError('targetRules.noBranch');
  } else if (!original.rules.some((rule) => rule.id === change.id))
    throw changed();
  const current = await readTargetRules(scope, signal);
  if (!current.editable || current.actor !== original.actor)
    throw unavailable();
  if (JSON.stringify(current.rules) !== JSON.stringify(original.rules))
    throw changed();
  signal.throwIfAborted();
  try {
    const id = await commit(scope, change, signal);
    const saved = await readTargetRules(scope, signal);
    if (saved.actor !== current.actor) throw changed();
    const rule = saved.rules.find((item) => item.id === id);
    if (
      change.type === 'create'
        ? rule?.name !== change.name ||
          rule.targetBranch !== change.targetBranch
        : !!rule
    )
      throw changed();
    return saved;
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof LocalizedError && error.key === 'targetRules.rejected')
      throw error;
    throw new LocalizedError('targetRules.unconfirmed');
  }
}
