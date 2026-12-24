import { createMemo, createUniqueId } from 'solid-js';
import type {
  CodeReference,
  Definition,
} from '@/shared/lib/code-navigation/core/types';
import { t } from '@/shared/lib/i18n';
import { styleSize } from '@/shared/lib/solid/dom';
import { HighlightedSourceCode } from '@/shared/ui/highlighted-source-code/ui';
import type { CodeNavigationVM, Preview, PreviewView } from '../../model/vm';
import { DefinitionHeader } from './definition-header';
import { DefinitionList } from './definition-list';
import { DefinitionTabs } from './definition-tabs';
import { ReferenceCodeLens } from './reference-code-lens';
import { ReferenceResults } from './reference-results';
export function DefinitionPreview(props: {
  entry: Preview;
  close: () => void;
  back?: () => void;
  select: (target: Definition) => void;
  selectView: (view: Exclude<PreviewView, 'usage'>) => void;
  selectReference: (reference: CodeReference) => void;
  navigation: CodeNavigationVM;
}) {
  const line = () => props.entry.target?.range.start.line ?? 1;
  const offset = createMemo(() => Math.max(0, line() - 4));
  const above = () => props.entry.y > window.innerHeight / 2;
  const old = createMemo(() => props.navigation.isBasePreview(props.entry));
  const panelId = createUniqueId();
  const isReferences = () => props.entry.view === 'references';
  const hasTabs = () => props.entry.target && props.entry.view !== 'usage';
  return (
    <div
      role="dialog"
      aria-label={t('navigation.definition')}
      data-definition-preview=""
      class="code-navigation-preview"
      style={{
        left: `clamp(8px, ${props.entry.x - 20}px, calc(100% - var(--code-navigation-width) - 8px))`,
        ...(above()
          ? {
              bottom: styleSize(window.innerHeight - props.entry.y + 12),
            }
          : {
              top: styleSize(props.entry.y + 12),
            }),
      }}
    >
      <DefinitionHeader
        entry={props.entry}
        back={props.back}
        close={props.close}
      />
      {hasTabs() && (
        <DefinitionTabs
          entry={props.entry}
          select={props.selectView}
          panelId={panelId}
        />
      )}
      <div
        id={hasTabs() ? panelId : undefined}
        role={hasTabs() ? 'tabpanel' : undefined}
        aria-labelledby={
          hasTabs() ? `${panelId}-${props.entry.view}` : undefined
        }
        class="code-navigation-panel"
      >
        {props.entry.target && isReferences() ? (
          <ReferenceResults
            result={props.entry.referenceResult}
            select={props.selectReference}
            retry={() => props.selectView('references')}
          />
        ) : props.entry.target && props.entry.content !== undefined ? (
          <div
            class="code-navigation-source"
            data-nav-path={props.entry.target.path}
            data-nav-old-path={old() ? props.entry.target.path : undefined}
            data-nav-offset={offset()}
          >
            <HighlightedSourceCode
              filePath={props.entry.target.path}
              content={props.entry.content}
              linkedRange={{
                start: line() - offset(),
                end: line() - offset(),
              }}
              lineOffset={offset()}
              renderCodeOverlay={
                props.entry.view === 'definition'
                  ? (lineNumber, text) =>
                      props.navigation.mayHaveReferenceLens(text, old()) ? (
                        <ReferenceCodeLens
                          navigation={props.navigation}
                          line={lineNumber}
                          old={old()}
                        />
                      ) : undefined
                  : undefined
              }
            />
          </div>
        ) : props.entry.choices?.length ? (
          <DefinitionList choices={props.entry.choices} select={props.select} />
        ) : (
          <div role="status" class="p-3 text-sm">
            {t(
              props.entry.error
                ? 'navigation.error'
                : props.entry.choices
                  ? 'navigation.missing'
                  : 'common.loading',
            )}
          </div>
        )}
      </div>
    </div>
  );
}
