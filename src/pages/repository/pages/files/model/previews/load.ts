import { bounded, PreviewTooLarge } from './formats/common';
import { parseGeoJson } from './formats/geojson';
import { type MarkupSource, readMarkup, safeMarkup } from './formats/markup';
import { parseNotebook } from './formats/notebook';
import { parseOpenApi } from './formats/openapi';
import type { StaticKind } from './kind';

export async function loadStaticPreview({
  kind,
  name,
  text,
  scope,
  signal,
}: {
  kind: StaticKind;
  name: string;
  text: string;
  scope?: MarkupSource;
  signal?: AbortSignal;
}) {
  try {
    const content = text.replace(/^\uFEFF/, '');
    switch (kind) {
      case 'markup': {
        if (!scope || !signal)
          return { type: 'error' as const, message: 'preview.server' as const };
        const html = await readMarkup(scope, name, text, signal);
        signal.throwIfAborted();
        return { type: 'markup' as const, fragment: safeMarkup(html, name) };
      }
      case 'notebook':
        return parseNotebook(content);
      case 'geojson':
        return parseGeoJson(content);
      case 'openapi':
        return await parseOpenApi(content, /\.json$/i.test(name));
      case 'mermaid':
        bounded(content.length, 20000);
        return { type: 'mermaid' as const, content };
    }
  } catch (error) {
    return {
      type: 'error' as const,
      message:
        error instanceof PreviewTooLarge
          ? ('preview.tooLarge' as const)
          : kind === 'markup'
            ? ('preview.server' as const)
            : ('preview.invalid' as const),
    };
  }
}
