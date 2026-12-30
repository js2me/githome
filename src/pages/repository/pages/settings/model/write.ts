import { getProject } from '@/shared/api/gitlab/endpoints/projects/get-project';
import {
  listPushKeys,
  type PushKey,
} from '@/shared/api/gitlab/endpoints/protection/options';
import {
  checkBranch,
  createRule,
  deleteRule,
  listRuleBranches,
  listRules,
  type Rule,
  type Scope,
  updateRule,
} from '@/shared/api/gitlab/endpoints/protection/rules';
import {
  type PatternReview,
  reviewPattern,
  sameReview,
  validPattern,
} from '@/shared/lib/gitlab/protection/patterns';
import {
  has,
  ruleBody,
  sameLevels,
  samePermissions,
} from '@/shared/lib/gitlab/protection/rules';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { canManage, canUnprotect } from './authorization';

export type Modification = { review: PatternReview } & (
  | { original?: Rule; draft: Rule }
  | { original: Rule; draft?: undefined }
);
export class ChangedImpact extends LocalizedError {
  constructor(readonly rules: Rule[]) {
    super('protection.impactChanged');
  }
}

export async function writeRule(
  scope: Scope,
  { original, draft, review }: Modification,
  keys: PushKey[] | undefined,
  signal: AbortSignal,
) {
  const [project, rules] = await Promise.all([
    getProject(scope.connection, scope.projectId, signal, 'no-store'),
    listRules(scope, signal),
  ]);
  const name = original?.name ?? draft?.name;
  if (
    !name ||
    name === '.' ||
    name === '..' ||
    original?.inherited ||
    project.id !== scope.projectId ||
    !canManage(project)
  )
    throw new LocalizedError('protection.changed');
  const wildcard = name.includes('*');
  if (wildcard && !original && !validPattern(name))
    throw new LocalizedError('protection.badPattern');
  const branches = wildcard ? await listRuleBranches(scope, signal) : [];
  if (!sameReview(review, reviewPattern(name, rules, branches)))
    throw new ChangedImpact(rules);
  const matching = rules.filter((r) => r.name === name);
  const latest = matching.find((r) => !r.inherited);
  if (original) {
    if (!latest || !samePermissions(latest, original, true))
      throw new LocalizedError('protection.changed');
    if (
      !(await canUnprotect(
        scope,
        project,
        latest.unprotect_access_levels,
        signal,
      ))
    )
      throw new LocalizedError('protection.lockout');
  } else {
    if (
      matching.length ||
      (!wildcard && (await checkBranch(scope, name, signal)).name !== name)
    )
      throw new LocalizedError('protection.changed');
  }
  if (!draft) {
    signal.throwIfAborted();
    await deleteRule(scope, name, signal);
    return;
  }

  const body = ruleBody(draft, latest);
  if (
    !sameLevels(
      draft.unprotect_access_levels,
      latest?.unprotect_access_levels,
    ) &&
    !(await canUnprotect(scope, project, draft.unprotect_access_levels, signal))
  )
    throw new LocalizedError('protection.lockout');

  const added = draft.push_access_levels.filter(
    (a) => a.deploy_key_id && !has(latest?.push_access_levels ?? [], a),
  );
  if (added.length) {
    const active = await listPushKeys(scope, signal);
    for (const a of added) {
      const key = keys?.find((key) => key.id === a.deploy_key_id);
      if (!key || !active.some((k) => k.id === key.id && k.title === key.title))
        throw new LocalizedError('protection.changed');
    }
  }
  signal.throwIfAborted();
  if (original) await updateRule(scope, name, body, signal);
  else await createRule(scope, body, signal);
}

export function verified(rules: Rule[], { original, draft }: Modification) {
  const name = original?.name ?? draft?.name;
  const current = rules.find((r) => r.name === name && !r.inherited);
  if (!draft) return !current;
  if (!current || (original && current.id !== original.id)) return false;
  if (original) return samePermissions(current, draft);
  // New REST rules default to a Maintainer grant. Never accept additional
  // actors when the server inserts the documented defaults.
  const expected = { ...draft };
  if (
    expected.unprotect_access_levels === undefined &&
    current.unprotect_access_levels
  )
    expected.unprotect_access_levels = current.unprotect_access_levels.length
      ? [{ access_level: 40 }]
      : [];
  if (
    expected.code_owner_approval_required === undefined &&
    current.code_owner_approval_required !== undefined
  )
    expected.code_owner_approval_required = false;
  return samePermissions(current, expected);
}
