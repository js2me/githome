import { routeConfig } from 'mobx-route';
import { isFullCommitSha } from '../../commit-sha';
import type { GitLabConnection } from '../../connection/connection';
import { parseBlobLineRange } from '../../links/blob';
import type { RepositoryPaths } from './repository-paths';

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
  projectId: number,
  file: RepositoryPaths,
) {
  for (const link of fragment.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const source = link.getAttribute('href')!;
    const image =
      link.matches('.no-attachment-icon') && link.querySelector('img');
    const target = image
      ? file.resolveImage(source, image.getAttribute('data-canonical-src'))
      : file.resolveLink(source);
    if (!target) continue;
    const { path, anchor } = target;
    const query = new URLSearchParams({ account: connection.id, file: path });
    query.set(isFullCommitSha(file.ref) ? 'commit' : 'branch', file.ref);
    if (anchor)
      query.set(parseBlobLineRange(anchor) ? 'lines' : 'anchor', anchor);
    const href = `/repository/${projectId}/files?${query}`;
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
