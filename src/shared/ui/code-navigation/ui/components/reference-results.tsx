import { ArrowUpRight, FileCode } from '@gravity-ui/icons';
import type { CodeReference } from '@/shared/lib/code-navigation/core/types';
import { t } from '@/shared/lib/i18n';
import type { Preview } from '../../model/vm';

function groupReferences(references: CodeReference[]) {
  const groups = new Map<string, CodeReference[]>();
  for (const reference of references) {
    const group = groups.get(reference.path);
    if (group) group.push(reference);
    else groups.set(reference.path, [reference]);
  }
  return [...groups];
}

function highlightReference({ preview, previewColumn, name }: CodeReference) {
  if (
    previewColumn === undefined ||
    previewColumn < 0 ||
    preview.slice(previewColumn, previewColumn + name.length) !== name
  )
    return preview;
  return (
    <>
      {preview.slice(0, previewColumn)}
      <mark className="code-navigation-match">{name}</mark>
      {preview.slice(previewColumn + name.length)}
    </>
  );
}

export function ReferenceResults({
  result,
  select,
  retry,
}: {
  result: Preview['referenceResult'];
  select: (reference: CodeReference) => void;
  retry: () => void;
}) {
  if (!result || result === 'loading')
    return (
      <div className="p-4 text-fg-muted text-sm" role="status">
        {t('common.loading')}
      </div>
    );

  if (result === 'error')
    return (
      <div
        className="flex items-center justify-between gap-2 p-4 text-sm"
        role="status"
      >
        {t('navigation.referencesError')}
        <button
          type="button"
          className="code-navigation-action"
          onClick={retry}
        >
          {t('navigation.referencesRetry')}
        </button>
      </div>
    );

  if (result === 'unsupported')
    return (
      <div className="p-4 text-fg-muted text-sm" role="status">
        {t('navigation.referencesUnavailable')}
      </div>
    );

  return (
    <div className="code-navigation-results" data-reference-results="">
      {!result.complete && (
        <p className="px-2 py-1 text-fg-muted text-xs">
          {t('navigation.referencesPartial')}
        </p>
      )}
      {!result.references.length && (
        <p className="px-2 py-1 text-fg-muted text-sm">
          {t('navigation.referencesEmpty')}
        </p>
      )}
      {groupReferences(result.references).map(([path, references]) => {
        const divider = path.lastIndexOf('/');
        return (
          <div
            className="code-navigation-file"
            key={path}
            data-reference-file={path}
          >
            <div className="code-navigation-file-header" title={path}>
              <FileCode
                aria-hidden
                className="size-3.5 shrink-0 text-accent-blue"
              />
              <span className="min-w-0 truncate font-medium">
                {path.slice(divider + 1)}
              </span>
              {divider >= 0 && (
                <span className="min-w-0 truncate text-fg-muted">
                  {path.slice(0, divider)}
                </span>
              )}
            </div>
            {references.map((reference) => (
              <button
                key={`${reference.range.start.line}:${reference.range.start.column}`}
                data-code-reference=""
                aria-label={`${path}:${reference.range.start.line} ${reference.preview}`}
                type="button"
                className="code-navigation-reference"
                onClick={() => select(reference)}
              >
                <span className="code-navigation-reference-number" aria-hidden>
                  {reference.range.start.line}
                </span>
                <code className="truncate" title={reference.preview}>
                  {highlightReference(reference)}
                </code>
                <ArrowUpRight
                  aria-hidden
                  className="code-navigation-reference-arrow size-3"
                />
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}
