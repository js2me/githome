import {
  fetchGitlabAssetBlob,
  fetchProxiedGitlabAssetBlob,
  gitlabApi,
  isGitlabProxiedAssetUrl,
  resolveGitlabAssetUrl,
} from '@/shared/api/gitlab';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  type RepositoryMarkdownFile,
  resolveRepositoryImage,
} from './media/repository-image';
import { resolveMarkdownUpload } from './project-upload';

export const hydrateGitlabImages = (
  root: DocumentFragment,
  connection: GitLabConnection,
  project: {
    projectId: number;
    projectPath: string;
    repositoryFile?: RepositoryMarkdownFile;
  },
) => {
  const controller = new AbortController();
  const { signal } = controller;
  const objectUrls: string[] = [];

  for (const image of root.querySelectorAll('img')) {
    // GitLab can put a transparent placeholder in src until its lazy loader runs.
    const src = image.getAttribute('data-src') || image.getAttribute('src');
    if (!src) continue;

    const canonical = image.getAttribute('data-canonical-src');
    const upload =
      resolveMarkdownUpload(src, connection.gitlabUrl, project) ??
      (canonical
        ? resolveMarkdownUpload(canonical, connection.gitlabUrl, project)
        : undefined);
    const file = project.repositoryFile;
    const path =
      !upload && file
        ? resolveRepositoryImage(
            src,
            canonical,
            connection.gitlabUrl,
            project.projectPath,
            file,
          )
        : undefined;
    const resolved = resolveGitlabAssetUrl(connection, src);
    const proxied =
      resolved && isGitlabProxiedAssetUrl(resolved) ? resolved : null;
    if (!upload && !(path && file) && !proxied) continue;

    image.removeAttribute('src');
    image.removeAttribute('srcset');
    const request = upload
      ? fetchGitlabAssetBlob(connection, upload.api, signal)
      : path && file
        ? gitlabApi.getRepositoryFileImage(
            connection,
            project.projectId,
            path,
            file.ref,
            signal,
          )
        : fetchProxiedGitlabAssetBlob(connection, proxied!, signal);
    void request
      .then((blob) => {
        if (signal.aborted) return;
        const objectUrl = URL.createObjectURL(blob);
        objectUrls.push(objectUrl);
        image.src = objectUrl;
      })
      .catch(() => {
        if (!signal.aborted && upload) image.src = upload.web;
      });
  }

  return () => {
    controller.abort();
    for (const objectUrl of objectUrls) {
      URL.revokeObjectURL(objectUrl);
    }
  };
};
