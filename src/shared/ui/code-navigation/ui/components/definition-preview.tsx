import { useId } from 'react';
import type {
  CodeReference,
  Definition,
} from '@/shared/lib/code-navigation/core/types';
import { t } from '@/shared/lib/i18n';
import { HighlightedSourceCode } from '@/shared/ui/highlighted-source-code/ui';
import type { CodeNavigationVM, Preview, PreviewView } from '../../model/vm';
import { DefinitionHeader } from './definition-header';
import { DefinitionList } from './definition-list';
import { DefinitionTabs } from './definition-tabs';
import { ReferenceCodeLens } from './reference-code-lens';
import { ReferenceResults } from './reference-results';

export function DefinitionPreview({
  entry,
  close,
  back,
  select,
  selectView,
  selectReference,
  navigation,
}: {
  entry: Preview;
  close: () => void;
  back?: () => void;
  select: (target: Definition) => void;
  selectView: (view: Exclude<PreviewView, 'usage'>) => void;
  selectReference: (reference: CodeReference) => void;
  navigation: CodeNavigationVM;
}) {
  const { target, choices, content, x, y } = entry;
  const line = target?.range.start.line ?? 1;
  const offset = Math.max(0, line - 4);
  const above = y > window.innerHeight / 2;
  const old = navigation.isBasePreview(entry);
  const panelId = useId();
  const isReferences = entry.view === 'references';
  const hasTabs = target && entry.view !== 'usage';
  return (
    <div
      role="dialog"
      aria-label={t('navigation.definition')}
      data-definition-preview=""
      className="code-navigation-preview"
      style={{
        left: `clamp(8px, ${x - 20}px, calc(100% - var(--code-navigation-width) - 8px))`,
        ...(above ? { bottom: window.innerHeight - y + 12 } : { top: y + 12 }),
      }}
    >
      <DefinitionHeader entry={entry} back={back} close={close} />
      {hasTabs && (
        <DefinitionTabs entry={entry} select={selectView} panelId={panelId} />
      )}
      <div
        id={hasTabs ? panelId : undefined}
        role={hasTabs ? 'tabpanel' : undefined}
        aria-labelledby={hasTabs ? `${panelId}-${entry.view}` : undefined}
        className="code-navigation-panel"
      >
        {target && isReferences ? (
          <ReferenceResults
            result={entry.referenceResult}
            select={selectReference}
            retry={() => selectView('references')}
          />
        ) : target && content !== undefined ? (
          <div
            key={target.path + line}
            className="code-navigation-source"
            data-nav-path={target.path}
            data-nav-old-path={old ? target.path : undefined}
            data-nav-offset={offset}
          >
            <HighlightedSourceCode
              filePath={target.path}
              content={content}
              linkedRange={{ start: line - offset, end: line - offset }}
              lineOffset={offset}
              renderCodeOverlay={
                entry.view === 'definition'
                  ? (lineNumber, text) =>
                      navigation.mayHaveReferenceLens(text, old) ? (
                        <ReferenceCodeLens
                          navigation={navigation}
                          line={lineNumber}
                          old={old}
                        />
                      ) : undefined
                  : undefined
              }
            />
          </div>
        ) : choices?.length ? (
          <DefinitionList choices={choices} select={select} />
        ) : (
          <div role="status" className="p-3 text-sm">
            {t(
              entry.error
                ? 'navigation.error'
                : choices
                  ? 'navigation.missing'
                  : 'common.loading',
            )}
          </div>
        )}
      </div>
    </div>
  );
}
