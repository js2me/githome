import DOMPurify from 'dompurify';
import { gitlabWebFetch } from '@/shared/api/gitlab/client';
import { validPath } from '@/shared/api/gitlab/endpoints/projects/forks/contracts';
import { readPatchResponse } from '@/shared/api/gitlab/endpoints/repository/compare/patch/limits';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { isOnline } from '@/shared/lib/query/connectivity';
import { resolveFileCommit } from '../../files/permalink';
import { encodePath, validGitPath } from '../../remote/folders/path';
import { RemoteRepository } from '../../remote/repository';
import { bounded, invalid } from './common';

export type MarkupSource = {
  connection: GitLabConnection;
  projectId: number;
  projectPath: string;
  ref: string;
  commitId?: string;
};

export async function readMarkup(
  scope: MarkupSource,
  path: string,
  content: string,
  signal: AbortSignal,
) {
  const { connection, projectId, projectPath, ref, commitId } = scope;
  bounded(content.length, 2 * 1024 * 1024);
  signal.throwIfAborted();
  if (!isOnline() || !validPath(projectPath) || !validGitPath(path) || !ref)
    invalid();
  const revision = isFullCommitSha(ref)
    ? ref
    : commitId && isFullCommitSha(commitId)
      ? commitId
      : await resolveFileCommit(
          new RemoteRepository(connection, projectId, signal),
          path,
          ref,
          content,
          null,
        );
  signal.throwIfAborted();
  const url = `/${encodePath(projectPath)}/-/blob/${revision}/${encodePath(path)}?format=json&viewer=rich&expanded=true`;
  const response = await gitlabWebFetch(connection, url, signal, {
    cache: 'no-store',
  });
  const blob = JSON.parse(await readPatchResponse(response, signal, true));
  if (
    blob?.path !== path ||
    blob.rich_viewer !== 'markup' ||
    blob.render_error ||
    typeof blob.html !== 'string' ||
    typeof blob.id !== 'string' ||
    !isFullCommitSha(blob.id) ||
    (blob.permalink && !blob.permalink.includes(`/-/blob/${revision}/`))
  )
    invalid();
  return blob.html as string;
}

export function safeMarkup(html: string, path: string) {
  // A template is inert. In particular, parsing it cannot start image loads.
  const template = document.createElement('template');
  template.innerHTML = html;
  const viewer = template.content.querySelector(
    '.blob-viewer[data-type="rich"][data-rich-type="markup"]',
  );
  const article = viewer?.querySelector('.js-markup-content');
  if (!article || viewer?.getAttribute('data-path') !== path) invalid();
  // Keep only the rendered document. Drop GitLab controls, links, arbitrary
  // styling and all resource URLs, even for images hosted on the same origin.
  const fragment = DOMPurify.sanitize(article, {
    ALLOWED_TAGS: [
      'div',
      'span',
      'p',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'strong',
      'b',
      'em',
      'i',
      'del',
      'code',
      'pre',
      'kbd',
      'small',
      'ol',
      'ul',
      'li',
      'dl',
      'dt',
      'dd',
      'blockquote',
      'br',
      'hr',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'caption',
      'details',
      'summary',
      'sup',
      'sub',
      'img',
    ],
    ALLOWED_ATTR: ['align', 'start', 'colspan', 'rowspan', 'alt'],
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  });
  for (const image of fragment.querySelectorAll('img'))
    image.replaceWith(image.alt || '…');
  if (!fragment.textContent?.trim()) invalid();
  return fragment;
}
