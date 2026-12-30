import {
  canManage,
  canUnprotect,
} from '@/pages/repository/pages/settings/model/authorization';
import {
  type Modification,
  verified,
  writeRule,
} from '@/pages/repository/pages/settings/model/write';
import { getProject } from '@/shared/api/gitlab/endpoints/projects/get-project';
import {
  type Access,
  checkBranch,
  listRules,
} from '@/shared/api/gitlab/endpoints/protection/rules';
import {
  type PatternReview,
  reviewPattern,
} from '@/shared/lib/gitlab/protection/patterns';
import { accessKey } from '@/shared/lib/gitlab/protection/rules';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { RepositoryBranch } from '@/shared/lib/repository-files/contracts';
import type { RemoteRepository } from '../repository';

export interface ProtectionReview {
  review: PatternReview;
  change?: Modification;
  blocked?: 'files.noExactRule' | 'protection.lockout';
}

export function describeGrant(level: Access) {
  switch (accessKey(level)) {
    case 'role-0':
      return t('protection.none');
    case 'role-30':
      return `${t('team.developer')}+`;
    case 'role-40':
      return `${t('team.maintainer')}+`;
    case 'role-60':
      return t('protection.admin');
  }
  const id =
    level.user_id ??
    level.group_id ??
    level.deploy_key_id ??
    level.member_role_id;
  return [
    level.access_level_description ??
      level.member_role_name ??
      t('protection.hidden'),
    id && `#${id}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

async function checkTarget(api: RemoteRepository, branch: RepositoryBranch) {
  const current = await checkBranch(api, branch.name, api.signal);
  if (
    current.name !== branch.name ||
    !branch.commit?.id ||
    current.commit?.id !== branch.commit.id ||
    current.protected !== branch.protected
  )
    throw new LocalizedError('protection.changed');
}

export async function reviewProtection(
  api: RemoteRepository,
  branch: RepositoryBranch,
  protect: boolean,
): Promise<ProtectionReview> {
  const { name } = branch;
  if (
    !name ||
    name.includes('*') ||
    name === '.' ||
    name === '..' ||
    !!branch.protected === protect
  )
    throw new LocalizedError('protection.changed');
  const [rules, project] = await Promise.all([
    listRules(api, api.signal),
    getProject(api.connection, api.projectId, api.signal, 'no-store'),
    checkTarget(api, branch),
  ]);
  if (project.id !== api.projectId || !canManage(project))
    throw new LocalizedError('protection.changed');
  const review = reviewPattern(name, rules, []);
  const original = rules.find((rule) => rule.name === name && !rule.inherited);
  if (!protect) {
    if (!original) return { review, blocked: 'files.noExactRule' };
    if (
      !(await canUnprotect(
        api,
        project,
        original.unprotect_access_levels,
        api.signal,
      ))
    )
      return { review, blocked: 'protection.lockout' };
    return { review, change: { original, review } };
  }
  if (original || review.related.length)
    throw new LocalizedError('protection.changed');
  return {
    review,
    change: {
      draft: {
        name,
        push_access_levels: [{ access_level: 40 }],
        merge_access_levels: [{ access_level: 40 }],
        allow_force_push: false,
      },
      review,
    },
  };
}

export async function applyProtection(
  api: RemoteRepository,
  branch: RepositoryBranch,
  change: Modification,
) {
  if (
    change.review.name !== branch.name ||
    !!change.original !== !!branch.protected
  )
    throw new LocalizedError('protection.changed');
  await checkTarget(api, branch);
  await writeRule(api, change, undefined, api.signal);
  try {
    return verified(await listRules(api, api.signal), change);
  } catch {
    api.signal.throwIfAborted();
    return false;
  }
}
