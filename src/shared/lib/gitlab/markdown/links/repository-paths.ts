import { marked } from 'marked';
import { normalizeGitlabBaseUrl } from '../../links/gitlab-url';

export interface RepositoryMarkdownFile {
  ref: string;
  filePath: string;
}

export type RepositoryPaths = ReturnType<typeof repositoryPaths>;

type Kind = 'link' | 'image';
const repositoryRoot = new URL('https://repository.invalid/');

function isRelative(source: string) {
  return source.length > 0 && !/^(?:[/#?]|[\w+.-]+:)/.test(source);
}

function relativePath(source: string, base: URL) {
  if (!isRelative(source)) return;
  const url = new URL(source, base);
  if (url.origin === repositoryRoot.origin)
    return decodeURIComponent(url.pathname.slice(1));
}

// The Markdown API expands relative URLs from the repository root, even for
// nested files. An image missing at that location gets /blob/ instead of /raw/.
export function repositoryPaths(
  text: string,
  gitlabUrl: string,
  projectPath: string,
  file: RepositoryMarkdownFile,
) {
  const project = new URL(
    `${normalizeGitlabBaseUrl(gitlabUrl)}/${projectPath}/`,
  );
  const prefix = `${decodeURIComponent(project.pathname)}-/`;
  const documentUrl = new URL(
    file.filePath.split('/').map(encodeURIComponent).join('/'),
    repositoryRoot,
  );
  const originals = new Map<string, string>();
  marked.walkTokens(marked.lexer(text), (token) => {
    if (token.type !== 'link' && token.type !== 'image') return;
    try {
      const rootPath = relativePath(token.href, repositoryRoot);
      const path = relativePath(token.href, documentUrl);
      if (!rootPath || !path) return;
      const anchor =
        token.type === 'link'
          ? decodeURIComponent(new URL(token.href, project).hash.slice(1))
          : '';
      originals.set(JSON.stringify([token.type, rootPath, anchor]), path);
    } catch {
      // Ignore malformed escapes in this URL only.
    }
  });

  function expandedPath(url: URL, kind: Kind, anchor: string) {
    const pathname = decodeURIComponent(url.pathname);
    if (!pathname.startsWith(prefix)) return;
    const match = /^(blob|raw)\/(.+)$/.exec(pathname.slice(prefix.length));
    if (!match || (kind === 'link' && match[1] !== 'blob')) return;
    const blob = match[2];
    const current = blob.startsWith(`${file.ref}/`);
    // GitLab may render against the default branch while viewing a commit.
    const rootPath = blob.slice(
      current ? file.ref.length + 1 : blob.indexOf('/') + 1,
    );
    const original = originals.get(JSON.stringify([kind, rootPath, anchor]));
    return original ?? (current ? rootPath : undefined);
  }

  function resolve(href: string, kind: Kind) {
    try {
      const url = new URL(href, project);
      if (url.origin !== project.origin || url.username || url.password) return;
      const anchor =
        kind === 'link' ? decodeURIComponent(url.hash.slice(1)) : '';
      const path =
        kind === 'link' && href.startsWith('#')
          ? file.filePath
          : (relativePath(href, documentUrl) ??
            expandedPath(url, kind, anchor));
      if (!path || path.endsWith('/') || path.includes('\0')) return;
      return { path, anchor };
    } catch {
      return;
    }
  }

  return {
    ...file,
    resolveLink: (href: string) => resolve(href, 'link'),
    resolveImage: (src: string, canonical?: string | null) =>
      resolve(canonical && isRelative(canonical) ? canonical : src, 'image'),
  };
}
