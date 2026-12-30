import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { fetchGitlabJson } from '../../../client';
import { fetchPaginatedItemsByKey } from '../../../fetch-paginated-items';

export type TemplateKind =
  | 'gitignores'
  | 'dockerfiles'
  | 'gitlab_ci_ymls'
  | 'licenses';
export interface FileTemplate {
  name: string;
  key: string;
  source_template_project_id?: number;
}

const templatesPath = (projectId: number, type: TemplateKind) =>
  `/projects/${projectId}/templates/${type}`;

export function fileTemplateId(item: FileTemplate) {
  return JSON.stringify([item.key, item.source_template_project_id]);
}

function valid(template: FileTemplate) {
  const { key, name, source_template_project_id: source } = template;
  return (
    typeof key === 'string' &&
    !!key &&
    key !== '.' &&
    key !== '..' &&
    typeof name === 'string' &&
    !!name &&
    (source == null || (Number.isSafeInteger(source) && source > 0))
  );
}

export function listFileTemplates(
  connection: GitLabConnection,
  projectId: number,
  type: TemplateKind,
  signal: AbortSignal,
) {
  return fetchPaginatedItemsByKey(
    (item: FileTemplate) => (valid(item) ? fileTemplateId(item) : undefined),
    connection,
    templatesPath(projectId, type),
    {},
    signal,
    undefined,
    'no-store',
  );
}

export async function loadFileTemplate(
  connection: GitLabConnection,
  projectId: number,
  type: TemplateKind,
  template: FileTemplate,
  signal: AbortSignal,
) {
  if (!valid(template)) throw new LocalizedError('files.templateError');
  const data = await fetchGitlabJson<{ content: string }>(
    connection,
    `${templatesPath(projectId, type)}/${encodeURIComponent(template.key)}`,
    {
      signal,
      cache: 'no-store',
      query: {
        source_template_project_id: template.source_template_project_id,
      },
    },
  );
  if (typeof data?.content !== 'string' || !data.content)
    throw new LocalizedError('files.templateError');
  return data.content;
}
