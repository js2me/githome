import type { CodeReference } from '@/shared/lib/code-navigation/core/types';
import { t } from '@/shared/lib/i18n';
import { ArrowUpRight, FileCode } from '@/shared/lib/solid/icons';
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
      <mark class="code-navigation-match">{name}</mark>
      {preview.slice(previewColumn + name.length)}
    </>
  );
}
export function ReferenceResults(_props: {
  result: Preview['referenceResult'];
  select: (reference: CodeReference) => void;
  retry: () => void;
}) {
  return (
    <>
      {(() => {
        if (!_props.result || _props.result === 'loading')
          return (
            <div class="p-4 text-fg-muted text-sm" role="status">
              {t('common.loading')}
            </div>
          );
        if (_props.result === 'error')
          return (
            <div
              class="flex items-center justify-between gap-2 p-4 text-sm"
              role="status"
            >
              {t('navigation.referencesError')}
              <button
                type="button"
                class="code-navigation-action"
                onClick={_props.retry}
              >
                {t('navigation.referencesRetry')}
              </button>
            </div>
          );
        if (_props.result === 'unsupported')
          return (
            <div class="p-4 text-fg-muted text-sm" role="status">
              {t('navigation.referencesUnavailable')}
            </div>
          );
        return (
          <div class="code-navigation-results" data-reference-results="">
            {!_props.result.complete && (
              <p class="px-2 py-1 text-fg-muted text-xs">
                {t('navigation.referencesPartial')}
              </p>
            )}
            {!_props.result.references.length && (
              <p class="px-2 py-1 text-fg-muted text-sm">
                {t('navigation.referencesEmpty')}
              </p>
            )}
            {groupReferences(_props.result.references).map(
              ([path, references]) => {
                const divider = path.lastIndexOf('/');
                return (
                  <div class="code-navigation-file" data-reference-file={path}>
                    <div class="code-navigation-file-header" title={path}>
                      <FileCode
                        aria-hidden="true"
                        className="size-3.5 shrink-0 text-accent-blue"
                      />
                      <span class="min-w-0 truncate font-medium">
                        {path.slice(divider + 1)}
                      </span>
                      {divider >= 0 && (
                        <span class="min-w-0 truncate text-fg-muted">
                          {path.slice(0, divider)}
                        </span>
                      )}
                    </div>
                    {references.map((reference) => (
                      <button
                        data-code-reference=""
                        aria-label={`${path}:${reference.range.start.line} ${reference.preview}`}
                        type="button"
                        class="code-navigation-reference"
                        onClick={() => _props.select(reference)}
                      >
                        <span
                          class="code-navigation-reference-number"
                          aria-hidden="true"
                        >
                          {reference.range.start.line}
                        </span>
                        <code class="truncate" title={reference.preview}>
                          {highlightReference(reference)}
                        </code>
                        <ArrowUpRight
                          aria-hidden="true"
                          className="code-navigation-reference-arrow size-3"
                        />
                      </button>
                    ))}
                  </div>
                );
              },
            )}
          </div>
        );
      })()}
    </>
  );
}
