import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { fetchGitlabJson, gitlabPostForm } from '../../client';
import type { ResourceKind } from '../projects/management';

export async function importArchive(
  connection: GitLabConnection,
  kind: ResourceKind,
  form: FormData,
  signal: AbortSignal,
) {
  const name = String(form.get('name') ?? '').trim();
  const path = String(form.get('path') ?? '').trim();
  const target = String(form.get('target') ?? '');
  const file = form.get('file');
  if (!name || !path || path.includes('/'))
    throw new LocalizedError('management.invalidPath');
  if (target && (!Number.isSafeInteger(Number(target)) || Number(target) < 1))
    throw new LocalizedError('management.invalidId');
  if (!file || typeof file === 'string' || !file.size)
    throw new LocalizedError('management.invalidFile');
  const body = new FormData();
  body.append('file', file);
  body.append('name', name);
  body.append('path', path);
  if (target)
    body.append(kind === 'projects' ? 'namespace_id' : 'parent_id', target);
  if (kind === 'projects') body.append('overwrite', 'false');
  const result = await gitlabPostForm<{ id?: number }>(
    connection,
    `/${kind}/import`,
    body,
    signal,
  );
  return result?.id && Number.isSafeInteger(result.id) && result.id > 0
    ? result.id
    : undefined;
}

export async function projectImportStatus(
  connection: GitLabConnection,
  id: number,
  signal: AbortSignal,
) {
  const { import_status, failed_relations } = await fetchGitlabJson<{
    import_status: string;
    failed_relations?: unknown[];
  }>(connection, `/projects/${id}/import`, { cache: 'no-store', signal });
  return t('management.importStatus', {
    status: import_status,
    failed: failed_relations?.length ?? 0,
  });
}
