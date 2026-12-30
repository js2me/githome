import type { GitLabRepositoryTreeItemDC } from '@/shared/api/gitlab/data-contracts';
import { checkBranch } from '@/shared/api/gitlab/endpoints/protection/rules';
import { fetchPaginatedItemsByKey } from '@/shared/api/gitlab/fetch-paginated-items';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import {
  normalizeGitlabBaseUrl,
  parseWebUrl,
} from '@/shared/lib/gitlab/links/gitlab-url';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { RepositoryEntry } from '@/shared/lib/repository-files/contracts';
import type { RemoteRepository } from '../repository';
import { encodePath, validGitPath } from './path';

export async function directoryPermalink(
  api: RemoteRepository,
  project: string,
  folder: RepositoryEntry & { id?: string },
  ref: string,
  branch: boolean,
) {
  const failed = new LocalizedError('files.copyFailed');
  const url = parseWebUrl(normalizeGitlabBaseUrl(api.connection.gitlabUrl));
  if (
    !url ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !validGitPath(project) ||
    folder.type !== 'tree' ||
    !validGitPath(folder.path) ||
    !validGitPath(ref)
  )
    throw failed;
  const current = branch ? await checkBranch(api, ref, api.signal) : undefined;
  const sha = branch ? current?.commit?.id : ref;
  if (!sha || !isFullCommitSha(sha) || (branch && current?.name !== ref))
    throw failed;
  api.signal.throwIfAborted();
  // Check the displayed tree object in its parent, pinned at the resolved SHA.
  // A branch may have moved or a folder may have been replaced by a file.
  const parent = folder.path.split('/').slice(0, -1).join('/');
  const items = await fetchPaginatedItemsByKey<GitLabRepositoryTreeItemDC>(
    (item) => item.path,
    api.connection,
    `${api.path}/tree`,
    { ref: sha, ...(parent && { path: parent }) },
    api.signal,
    undefined,
    'no-store',
  );
  const match = items.find((item) => item.path === folder.path);
  if (match?.type !== 'tree' || (folder.id && match.id !== folder.id))
    throw failed;
  return `${url.href.replace(/\/+$/, '')}/${encodePath(project)}/-/tree/${sha}/${encodePath(folder.path)}`;
}
