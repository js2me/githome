import { marked } from 'marked';
import { routeConfig } from 'mobx-route';
import { isFullCommitSha } from '../../commit-sha';
import type { GitLabConnection } from '../../connection/connection';
import { parseBlobLineRange } from '../../links/blob';
import { normalizeGitlabBaseUrl } from '../../links/gitlab-url';
import {
  type RepositoryMarkdownFile,
  relativePath,
} from '../media/repository-image';

// The Markdown API expands relative links from the repository root. Match
// those URLs to the source before resolving them from the actual document.
export function repositoryLinkResolver(
  text: string,
  gitlabUrl: string,
  projectPath: string,
  file: RepositoryMarkdownFile,
) {
  const project = new URL(
    `${normalizeGitlabBaseUrl(gitlabUrl)}/${projectPath}/`,
  );
  const prefix = `${decodeURIComponent(project.pathname)}-/blob/`;
  const originals = new Map<string, string>();
  marked.walkTokens(marked.lexer(text), (token) => {
    if (token.type !== 'link') return;
    const href = token.href;
    try {
      const path = relativePath(href, 'README.md');
      const anchor = decodeURIComponent(new URL(href, project).hash.slice(1));
      if (path) originals.set(JSON.stringify([path, anchor]), href);
    } catch {
      // Ignore malformed escapes in this link only.
    }
  });

  return (href: string) => {
    try {
      const url = new URL(href, project);
      if (url.origin !== project.origin || url.username || url.password) return;
      const anchor = decodeURIComponent(url.hash.slice(1));
      let path = href.startsWith('#')
        ? file.filePath
        : relativePath(href, file.filePath);
      if (!path) {
        const pathname = decodeURIComponent(url.pathname);
        if (!pathname.startsWith(prefix)) return;
        const blob = pathname.slice(prefix.length);
        const current = blob.startsWith(`${file.ref}/`);
        const rootPath = blob.slice(
          current ? file.ref.length + 1 : blob.indexOf('/') + 1,
        );
        const original = originals.get(JSON.stringify([rootPath, anchor]));
        path = original
          ? relativePath(original, file.filePath)
          : current
            ? rootPath
            : undefined;
      }
      if (!path || path.endsWith('/') || path.includes('\0')) return;
      return { path, anchor };
    } catch {
      return;
    }
  };
}

export function scrollToMarkdownAnchor(container: HTMLElement, anchor: string) {
  const target = [
    ...container.querySelectorAll<HTMLElement>('[id], a[name]'),
  ].find((node) =>
    [anchor, `user-content-${anchor}`].includes(
      node.id || node.getAttribute('name') || '',
    ),
  );
  if (!target) return;
  for (
    let details = target.closest('details');
    details;
    details = details.parentElement?.closest('details') ?? null
  ) {
    details.open = true;
  }
  target.scrollIntoView({ block: 'start', behavior: 'instant' });
}

export function hydrateRepositoryLinks(
  fragment: DocumentFragment,
  connection: GitLabConnection,
  project: { projectId: number; projectPath: string; text: string },
  file: RepositoryMarkdownFile,
) {
  const resolve = repositoryLinkResolver(
    project.text,
    connection.gitlabUrl,
    project.projectPath,
    file,
  );
  for (const link of fragment.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const target = resolve(link.getAttribute('href')!);
    if (!target) continue;
    const { path, anchor } = target;
    const query = new URLSearchParams({ account: connection.id, file: path });
    query.set(isFullCommitSha(file.ref) ? 'commit' : 'branch', file.ref);
    if (anchor)
      query.set(parseBlobLineRange(anchor) ? 'lines' : 'anchor', anchor);
    const href = `/repository/${project.projectId}/files?${query}`;
    link.setAttribute('href', href);
    link.removeAttribute('target');
    link.addEventListener('click', (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      event.preventDefault();
      routeConfig.get().history.push(href);
      const container = link.closest<HTMLElement>('.gitlab-markdown');
      if (container && path === file.filePath && anchor)
        scrollToMarkdownAnchor(container, anchor);
    });
  }
}
