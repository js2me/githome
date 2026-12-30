import type { GitLabIssue } from '@/shared/api/gitlab/endpoints/issues/contracts';
import { validNewBranchName } from '@/shared/api/gitlab/endpoints/repository/commits/create-branch';

// Match GitLab's Issue.to_branch_name using the project template. Confidential
// titles must never leak into a ref, a suggestion search or a commit message.
function parameterize(text: string) {
  return text
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
    .replace(/ß/g, 'ss')
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe')
    .replace(/ø/g, 'o')
    .replace(/ł/g, 'l')
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function issueBranchName(
  issue: Pick<GitLabIssue, 'iid' | 'title' | 'confidential'>,
  template?: string | null,
  username?: string,
) {
  const id = String(issue.iid);
  if (issue.confidential) return `${id}-confidential-issue`;
  const title = parameterize(issue.title).toLowerCase();
  const tokens = { id, title, branch_creator: parameterize(username ?? '') };
  const generate =
    template?.trim() &&
    (tokens.branch_creator || !template.includes('%{branch_creator}'));
  let name =
    generate && template
      ? template.replace(
          /%\{(id|title|branch_creator)\}/g,
          (_match, token: keyof typeof tokens) => tokens[token],
        )
      : [id, title].filter(Boolean).join('-');
  if (Array.from(name).length > 100)
    name = Array.from(name)
      .slice(0, 100)
      .join('')
      .replace(/-[^-]*$/, '');
  return validNewBranchName(name) && !name.includes('%{') ? name : id;
}

export function availableBranch(
  base: string,
  branches: readonly { name: string }[],
) {
  const names = new Set(branches.map(({ name }) => name));
  let candidate = base;
  for (let suffix = 2; names.has(candidate); suffix++)
    candidate = `${base}-${suffix}`;
  return candidate;
}
