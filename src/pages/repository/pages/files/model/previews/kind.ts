import { isMarkdownPath } from '../files/repository-tree-utils';

export function filePreviewKind(path: string) {
  if (isMarkdownPath(path)) return 'markdown';
  const name = path.split('/').at(-1)?.toLowerCase() ?? '';
  if (
    /\.(?:rst|adoc|asciidoc|ad|textile|rdoc|org|creole|wiki|mediawiki)$/.test(
      name,
    )
  )
    return 'markup';
  if (name.endsWith('.ipynb')) return 'notebook';
  if (name.endsWith('.geojson')) return 'geojson';
  if (name.endsWith('.mermaid')) return 'mermaid';
  if (/(?:openapi|swagger).*[.](?:ya?ml|json)$/.test(name)) return 'openapi';
  return undefined;
}

export type StaticKind = Exclude<
  ReturnType<typeof filePreviewKind>,
  'markdown' | undefined
>;
