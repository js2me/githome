import { normalizeGitlabBaseUrl } from '../../links/gitlab-url';

export interface RepositoryMarkdownFile {
  ref: string;
  filePath: string;
}

const repository = 'https://repository.invalid';

export function relativePath(source: string, filePath: string) {
  if (!source || /^(?:[/#?]|[\w+.-]+:)/.test(source)) return;
  const location = filePath.split('/').map(encodeURIComponent).join('/');
  const url = new URL(source, new URL(location, repository));
  if (url.origin === repository)
    return decodeURIComponent(url.pathname.slice(1));
}

export function resolveRepositoryImage(
  src: string,
  canonicalSrc: string | null,
  gitlabUrl: string,
  projectPath: string,
  file: RepositoryMarkdownFile,
) {
  try {
    // GitLab's Markdown API renders without the Markdown file's directory.
    // A canonical relative URL preserves the author's original path.
    const relative =
      relativePath(canonicalSrc ?? '', file.filePath) ??
      relativePath(src, file.filePath);
    if (relative && !relative.includes('\0')) return relative;

    const base = new URL(normalizeGitlabBaseUrl(gitlabUrl));
    const url = new URL(src, base);
    if (url.origin !== base.origin || url.username || url.password) return;
    const prefix = base.pathname.replace(/\/+$/, '');
    const raw = [prefix, projectPath, '-', 'raw', file.ref, ''].join('/');
    const path = decodeURIComponent(url.pathname);
    if (!path.startsWith(raw)) return;
    const image = path.slice(raw.length);
    if (image && !image.includes('\0')) return image;
  } catch {
    return;
  }
}
