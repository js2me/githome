import { reaction } from '@xmob/core';
import { fetchGitlabAssetBlob } from '@/shared/api/gitlab';
import { ClipboardFeedback } from '@/shared/lib/clipboard-feedback';
import { t } from '@/shared/lib/i18n';
import type { GitLabConnection } from '../connection/connection';
import { resolveMarkdownUpload } from './project-upload';

export function hydrateGitlabVideos(
  root: DocumentFragment,
  connection: GitLabConnection,
  project: { projectId: number; projectPath: string },
) {
  const uploads = [...root.querySelectorAll('video')].flatMap((video) => {
    const source =
      video.getAttribute('src') ??
      video.querySelector('source[src]')?.getAttribute('src');
    const upload =
      source && resolveMarkdownUpload(source, connection.gitlabUrl, project);
    return upload ? [{ video, upload }] : [];
  });
  if (!uploads.length) return;

  const controller = new AbortController();
  const { signal } = controller;
  const objectUrls: string[] = [];
  const loaders = new Map<Element, () => void>();
  const observer =
    typeof IntersectionObserver === 'undefined'
      ? undefined
      : new IntersectionObserver((entries) => {
          for (const { isIntersecting, target } of entries) {
            if (!isIntersecting) continue;
            observer?.unobserve(target);
            loaders.get(target)?.();
            loaders.delete(target);
          }
        });

  for (const { video, upload } of uploads) {
    video.removeAttribute('src');
    for (const child of video.querySelectorAll('source')) child.remove();
    video.addEventListener(
      'error',
      () => {
        const doc = video.ownerDocument;
        const button = doc.createElement('button');
        const feedback = doc.createElement('span');
        const label = t('common.copyLink');
        const clipboard = new ClipboardFeedback(signal);
        button.type = 'button';
        button.className = 'glass-control rounded-md px-2 py-1 text-sm';
        button.textContent = label;
        button.setAttribute('aria-label', label);
        feedback.className = 'sr-only';
        feedback.setAttribute('role', 'status');
        button.addEventListener(
          'click',
          () => void clipboard.copy(() => upload.web),
          { signal },
        );
        reaction(
          () => clipboard.status,
          (status) => {
            const message =
              status === 'copied'
                ? t('review.copied')
                : status === 'failed'
                  ? t('review.couldNotCopy')
                  : '';
            button.textContent = message || label;
            feedback.textContent = message;
          },
          { signal },
        );
        video.after(button, feedback);
      },
      { once: true, signal },
    );

    const load = () => {
      void fetchGitlabAssetBlob(connection, upload.api, signal)
        .then((blob) => {
          if (signal.aborted) return;
          if (!blob.size || /^(?:text\/|application\/json)/i.test(blob.type))
            throw new Error('GitLab returned a non-video response');
          const objectUrl = URL.createObjectURL(blob);
          objectUrls.push(objectUrl);
          video.src = objectUrl;
        })
        .catch(() => {
          // Older GitLab versions may only serve uploads via the original URL.
          if (!signal.aborted) video.src = upload.web;
        });
    };
    if (observer) {
      loaders.set(video, load);
      observer.observe(video);
    } else load();
  }

  return () => {
    controller.abort();
    observer?.disconnect();
    for (const url of objectUrls) URL.revokeObjectURL(url);
  };
}
