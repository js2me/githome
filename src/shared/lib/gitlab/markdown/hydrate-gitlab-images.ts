import {
  fetchGitlabAssetBlob,
  fetchProxiedGitlabAssetBlob,
  gitlabApi,
  isGitlabProxiedAssetUrl,
  resolveGitlabAssetUrl,
} from '@/shared/api/gitlab';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { reserveRepositoryImage } from './images/dimensions';
import type { RepositoryPaths } from './links/repository-paths';
import { resolveMarkdownUpload } from './project-upload';

export const hydrateGitlabImages = (
  root: DocumentFragment,
  connection: GitLabConnection,
  project: { projectId: number; projectPath: string },
  file?: RepositoryPaths,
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
    const path = !upload && file?.resolveImage(src, canonical)?.path;
    const resolved = resolveGitlabAssetUrl(connection, src);
    const proxied =
      resolved && isGitlabProxiedAssetUrl(resolved) ? resolved : null;
    if (!upload && !(path && file) && !proxied) continue;

    image.removeAttribute('src');
    image.removeAttribute('srcset');
    const reservation =
      path && file
        ? reserveRepositoryImage(
            image,
            connection,
            project.projectId,
            file.ref,
            path,
            signal,
          )
        : undefined;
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
        reservation?.observe();
        image.src = objectUrl;
      })
      .catch(() => {
        if (signal.aborted) return;
        reservation?.failed();
        if (upload) image.src = upload.web;
      });
  }

  return () => {
    controller.abort();
    for (const objectUrl of objectUrls) {
      URL.revokeObjectURL(objectUrl);
    }
  };
};
