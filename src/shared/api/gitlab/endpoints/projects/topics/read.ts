import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { buildGitlabPath, gitlabFetch } from '../../../client';
import { positive } from '../../merge-requests/approval-rules/contracts';
import { topicKey, topicName } from './names';

export interface Topic {
  name: string;
  title?: string;
  projects?: number;
}
const perPage = 12;
export async function findTopics(
  connection: GitLabConnection,
  query: string,
  page: number,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const failed = () => new LocalizedError('projectTopics.failed');
  if (
    !positive(page) ||
    (connection.provider && connection.provider !== 'gitlab')
  )
    throw failed();
  const path = buildGitlabPath('/topics', {
    page,
    per_page: perPage,
    ...(query.trim() && { search: query.trim() }),
  });
  const response = await gitlabFetch(connection, path, signal, {
    redirect: 'error',
    cache: 'no-store',
  });
  const rows = await response.json();
  signal.throwIfAborted();
  if (!Array.isArray(rows)) throw failed();
  // Ignore avatars and descriptions supplied by third parties.
  const data = new Map<string, Topic>();
  for (const row of rows) {
    if (!positive(row?.id) || !topicName(row.name)) continue;
    data.set(topicKey(row.name), {
      name: row.name,
      title:
        typeof row.title === 'string' &&
        topicKey(row.title.trim()) !== topicKey(row.name)
          ? row.title.trim()
          : undefined,
      projects:
        Number.isSafeInteger(row.total_projects_count) &&
        row.total_projects_count >= 0
          ? row.total_projects_count
          : undefined,
    });
  }
  const next = response.headers.get('X-Next-Page');
  const last = response.headers.get('X-Total-Pages');
  const hasMore =
    rows.length > 0 &&
    (next != null
      ? Number(next) === page + 1
      : last
        ? Number(last) > page
        : rows.length === perPage);
  return { items: [...data.values()], hasMore };
}
