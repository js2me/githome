import { buildGitlabPath, gitlabFetch } from '@/shared/api/gitlab/client';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { RemoteRepository } from '../repository';
import { validGitPath } from './path';

export const archiveFormats = ['zip', 'tar.gz', 'tar.bz2', 'tar'] as const;
export interface ArchiveSource {
  path?: string;
  ref: string;
  branch: boolean;
  project: string;
}
function excludePaths(input: string) {
  const paths = input.split(/\r?\n/).filter(Boolean);
  if (
    paths.some(
      (path) =>
        !validGitPath(path) || path.includes(',') || path.trim() !== path,
    )
  )
    throw new LocalizedError('folders.invalidExclusion');
  return paths.length ? [...new Set(paths)].join(',') : undefined;
}
export function archiveRequest(
  apiPath: string,
  source: ArchiveSource,
  data: FormData,
) {
  const format = archiveFormats.find((item) => item === data.get('format'));
  const { ref, path, project, branch } = source;
  if (
    !format ||
    (path !== undefined && !validGitPath(path)) ||
    !validGitPath(project) ||
    (branch ? !validGitPath(ref) : !isFullCommitSha(ref))
  )
    throw new LocalizedError('folders.invalidArchive');
  const scope = (path ?? project).split('/').at(-1);
  const suffix = branch ? ref : ref.slice(0, 8);
  return {
    url: buildGitlabPath(`${apiPath}/archive.${format}`, {
      sha: ref,
      ref_type: branch ? 'heads' : undefined,
      path,
      include_lfs_blobs: data.has('lfs'),
      exclude_paths: excludePaths(String(data.get('exclude') ?? '')),
    }),
    name:
      `${scope}-${suffix}`.replace(/[\\/:*?"<>|]/g, '-').slice(0, 150) +
      '.' +
      format,
  };
}
export async function downloadArchive(
  api: RemoteRepository,
  source: ArchiveSource,
  data: FormData,
) {
  const { url, name } = archiveRequest(api.path, source, data);
  api.signal.throwIfAborted();
  const result = await gitlabFetch(api.connection, url, api.signal, {
    cache: 'no-store',
    redirect: 'error',
  });
  if (
    result.status !== 200 ||
    result.redirected ||
    /html|json|xml/i.test(result.headers.get('Content-Type') ?? '')
  )
    throw new LocalizedError('folders.invalidArchive');
  const blob = await result.blob();
  if (!blob.size) throw new LocalizedError('folders.invalidArchive');
  return { blob, name };
}
