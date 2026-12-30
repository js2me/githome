import type { RelatedIssue } from '@/shared/api/gitlab/endpoints/merge-requests/relations/read';
import {
  type GitLabConnection,
  normalizeJiraBaseUrl,
} from '@/shared/lib/gitlab/connection/connection';
import {
  getJiraProjectUrl,
  JIRA_KEY_PATTERN,
} from '@/shared/lib/gitlab/markdown/jira-links';
import { t } from '@/shared/lib/i18n';
import { accountQuery } from '@/shared/lib/navigation/account-location';

export function issueReference(issue: RelatedIssue, projectId: number) {
  if (issue.kind === 'external') return issue.id;
  if (issue.projectId === projectId) return `#${issue.iid}`;
  return (
    issue.fullReference ??
    t('mrRelated.projectIssue', {
      project: issue.projectId,
      iid: issue.iid,
    })
  );
}

export function issueHref(
  issue: RelatedIssue,
  connection: GitLabConnection,
  jiraLinks: Record<string, string>,
) {
  if (issue.kind === 'gitlab')
    return `/repository/${issue.projectId}/issues/${issue.iid}?${new URLSearchParams(accountQuery(connection.id))}`;
  const key = issue.id.toUpperCase();
  if (JIRA_KEY_PATTERN.exec(key)?.[0] !== key) return;
  const known = jiraLinks[key];
  if (known && getJiraProjectUrl(known, key)) {
    const url = new URL(known);
    return url.origin + url.pathname;
  }
  const base = normalizeJiraBaseUrl(connection.jiraUrl);
  return base && `${base}/browse/${key}`;
}
