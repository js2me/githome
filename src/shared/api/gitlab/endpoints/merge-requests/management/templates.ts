import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { fetchGitlabJson } from '../../../client';
import { fetchPaginatedItemsByKey } from '../../../fetch-paginated-items';

export interface MergeRequestTemplate {
  key: string;
  name: string;
  source_template_project_id?: number;
}

const path = (id: number) => `/projects/${id}/templates/merge_requests`;

export function templateId(template: MergeRequestTemplate) {
  return JSON.stringify([template.key, template.source_template_project_id]);
}

// GitLab omits the MR creator from Co-authored-by trailers. Only fetch this
// private field on explicit expansion, never cache it in the template library.
export async function getCommitEmail(
  connection: GitLabConnection,
  signal: AbortSignal,
) {
  const user = await fetchGitlabJson<{
    commit_email?: string | null;
    email?: string | null;
  }>(connection, '/user', { signal, cache: 'no-store' });
  return user.commit_email || user.email || undefined;
}

export function listTemplates(
  connection: GitLabConnection,
  projectId: number,
  signal: AbortSignal,
) {
  return fetchPaginatedItemsByKey(
    (template: MergeRequestTemplate) =>
      typeof template.key === 'string' &&
      template.key &&
      typeof template.name === 'string'
        ? templateId(template)
        : undefined,
    connection,
    path(projectId),
    {},
    signal,
    undefined,
    'no-store',
  );
}

export async function readTemplate(
  connection: GitLabConnection,
  projectId: number,
  template: MergeRequestTemplate,
  signal: AbortSignal,
) {
  const { key, source_template_project_id } = template;
  if (!key || key === '.' || key === '..')
    throw new LocalizedError('mrManage.templateError');
  const result = await fetchGitlabJson<{ content: string }>(
    connection,
    `${path(projectId)}/${encodeURIComponent(key)}`,
    { signal, cache: 'no-store', query: { source_template_project_id } },
  );
  if (typeof result?.content !== 'string')
    throw new LocalizedError('mrManage.templateError');
  return result.content;
}
