import { GitLabApiError } from '@/shared/api/gitlab/client';
import type { GitLabCommitDC } from '@/shared/api/gitlab/data-contracts';
import { getIssue } from '@/shared/api/gitlab/endpoints/issues/issues';
import { getCommitEmail } from '@/shared/api/gitlab/endpoints/merge-requests/management/templates';
import { getRepositoryComparison } from '@/shared/api/gitlab/endpoints/repository/compare/get-comparison';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { previewRefs } from '../compare/preview';
import { editorText } from './description';

interface Context {
  projectId: number;
  targetId: number;
  source: string;
  target: string;
  title: string;
  autoClose?: boolean;
}

const commitsPattern =
  /%\{(?:first_commit|first_multiline_commit(?:_description)?|all_commits|co_authored_by|commits_count)\}/;
const branchPattern = /%\{(source_branch|target_branch)\}/g;

export function hasVariables(value: string) {
  return (
    commitsPattern.test(value) ||
    value.includes('%{closes_issue}') ||
    /%\{(?:source|target)_branch\}/.test(value)
  );
}

export function fillBranches(value: string, source: string, target: string) {
  return value.replace(
    branchPattern,
    (token, key) => (key === 'source_branch' ? source : target).trim() || token,
  );
}

function commitValues(
  commits: GitLabCommitDC[],
  title: string,
  creator?: string,
) {
  // Compare returns commits in chronological order. GitLab's recent commits
  // list, used for trailers and the changelog, starts with the newest.
  const recent = commits.slice(-100).reverse();
  const nonMerge = recent.filter(
    (commit) => (commit.parent_ids?.length ?? 0) < 2,
  );
  const messages = nonMerge.map((commit) =>
    editorText(commit.message ?? commit.title).trim(),
  );
  const multiline = messages.findLast((message) => message.includes('\n'));
  const authors = new Map<string, string>();
  for (const { author_email, author_name } of recent)
    if (author_email && author_name && author_email !== creator)
      authors.set(author_email, author_name);
  const encoder = new TextEncoder();
  return {
    commits_count: String(commits.length),
    first_commit: commits[0]?.message?.trim() ?? '',
    first_multiline_commit: multiline ?? title,
    first_multiline_commit_description:
      multiline?.slice(multiline.indexOf('\n') + 1).trim() ?? '',
    co_authored_by: [...authors]
      .map(([email, name]) => `Co-authored-by: ${name} <${email}>`)
      .join('\n'),
    all_commits: messages
      .map((message, i) =>
        encoder.encode(message).length > 100 * 1024
          ? `* ${nonMerge[i].title}\n\n-- Skipped commit body exceeding 100KiB in size.`
          : `* ${message}`,
      )
      .join('\n\n'),
  };
}

async function closingReference(
  connection: GitLabConnection,
  context: Context,
  signal: AbortSignal,
) {
  const issueIid = Number(/^(\d+)-/.exec(context.source)?.[1]);
  if (!Number.isSafeInteger(issueIid) || !issueIid) return '';
  const projectId = context.targetId;
  try {
    const issue = await getIssue(connection, { projectId, issueIid }, signal);
    if (issue.project_id !== projectId || issue.iid !== issueIid) return '';
    return `${context.autoClose === false ? 'Related to' : 'Closes'} #${issueIid}`;
  } catch (error) {
    if (error instanceof GitLabApiError && error.status === 404) return '';
    throw error;
  }
}

export async function expandVariables(
  value: string,
  connection: GitLabConnection,
  context: Context,
  signal: AbortSignal,
) {
  const { projectId, targetId, source, target, title } = context;
  const refs = previewRefs(projectId, targetId, source, target);
  if (!refs) return value;
  const [comparison, closes, creator] = await Promise.all([
    commitsPattern.test(value)
      ? getRepositoryComparison(connection, projectId, refs, signal)
      : undefined,
    value.includes('%{closes_issue}')
      ? closingReference(connection, context, signal)
      : undefined,
    value.includes('%{co_authored_by}')
      ? getCommitEmail(connection, signal)
      : undefined,
  ]);
  signal.throwIfAborted();
  // A timed-out diff can still carry the full authenticated commit list.
  if (
    commitsPattern.test(value) &&
    (!Array.isArray(comparison?.commits) ||
      comparison.commits.some((commit) => typeof commit?.message !== 'string'))
  )
    throw new Error('Incomplete GitLab comparison');
  const values: Record<string, string | undefined> = {
    source_branch: refs.to,
    target_branch: refs.from,
    closes_issue: closes,
    ...(comparison && commitValues(comparison.commits, title, creator)),
  };
  // Substitute once, so tokens in commit messages are never interpreted.
  return value
    .replace(/\n\n%\{(\w+)\}(\n\n|$)/g, (line, key, after) =>
      values[key] === '' ? after : line,
    )
    .replace(/^%\{(\w+)\}\n/gm, (line, key) => (values[key] === '' ? '' : line))
    .replace(/%\{(\w+)\}/g, (token, key) =>
      Object.hasOwn(values, key) ? (values[key] ?? token) : token,
    );
}
