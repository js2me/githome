import { createUniqueId } from 'solid-js';
import type {
  CodeReference,
  Definition,
} from '@/shared/lib/code-navigation/core/types';
import { t } from '@/shared/lib/i18n';
import { derived, styleSize } from '@/shared/lib/solid/dom';
import { HighlightedSourceCode } from '@/shared/ui/highlighted-source-code/ui';
import type { CodeNavigationVM, Preview, PreviewView } from '../../model/vm';
import { DefinitionHeader } from './definition-header';
import { DefinitionList } from './definition-list';
import { DefinitionTabs } from './definition-tabs';
import { ReferenceCodeLens } from './reference-code-lens';
import { ReferenceResults } from './reference-results';
export function DefinitionPreview(_props: {
  entry: Preview;
  close: () => void;
  back?: () => void;
  select: (target: Definition) => void;
  selectView: (view: Exclude<PreviewView, 'usage'>) => void;
  selectReference: (reference: CodeReference) => void;
  navigation: CodeNavigationVM;
}) {
  const line = derived(() => _props.entry.target?.range.start.line ?? 1);
  const offset = derived(() => Math.max(0, line.value - 4));
  const above = derived(() => _props.entry.y > window.innerHeight / 2);
  const old = derived(() => _props.navigation.isBasePreview(_props.entry));
  const panelId = createUniqueId();
  const isReferences = derived(() => _props.entry.view === 'references');
  const hasTabs = derived(
    () => _props.entry.target && _props.entry.view !== 'usage',
  );
  return (
    <div
      role="dialog"
      aria-label={t('navigation.definition')}
      data-definition-preview=""
      class="code-navigation-preview"
      style={{
        left: `clamp(8px, ${_props.entry.x - 20}px, calc(100% - var(--code-navigation-width) - 8px))`,
        ...(above.value
          ? {
              bottom: styleSize(window.innerHeight - _props.entry.y + 12),
            }
          : {
              top: styleSize(_props.entry.y + 12),
            }),
      }}
    >
      <DefinitionHeader
        entry={_props.entry}
        back={_props.back}
        close={_props.close}
      />
      {hasTabs.value && (
        <DefinitionTabs
          entry={_props.entry}
          select={_props.selectView}
          panelId={panelId}
        />
      )}
      <div
        id={hasTabs.value ? panelId : undefined}
        role={hasTabs.value ? 'tabpanel' : undefined}
        aria-labelledby={
          hasTabs.value ? `${panelId}-${_props.entry.view}` : undefined
        }
        class="code-navigation-panel"
      >
        {_props.entry.target && isReferences.value ? (
          <ReferenceResults
            result={_props.entry.referenceResult}
            select={_props.selectReference}
            retry={() => _props.selectView('references')}
          />
        ) : _props.entry.target && _props.entry.content !== undefined ? (
          <div
            class="code-navigation-source"
            data-nav-path={_props.entry.target.path}
            data-nav-old-path={old.value ? _props.entry.target.path : undefined}
            data-nav-offset={offset.value}
          >
            <HighlightedSourceCode
              filePath={_props.entry.target.path}
              content={_props.entry.content}
              linkedRange={{
                start: line.value - offset.value,
                end: line.value - offset.value,
              }}
              lineOffset={offset.value}
              renderCodeOverlay={
                _props.entry.view === 'definition'
                  ? (lineNumber, text) =>
                      _props.navigation.mayHaveReferenceLens(
                        text,
                        old.value,
                      ) ? (
                        <ReferenceCodeLens
                          navigation={_props.navigation}
                          line={lineNumber}
                          old={old.value}
                        />
                      ) : undefined
                  : undefined
              }
            />
          </div>
        ) : _props.entry.choices?.length ? (
          <DefinitionList
            choices={_props.entry.choices}
            select={_props.select}
          />
        ) : (
          <div role="status" class="p-3 text-sm">
            {t(
              _props.entry.error
                ? 'navigation.error'
                : _props.entry.choices
                  ? 'navigation.missing'
                  : 'common.loading',
            )}
          </div>
        )}
      </div>
    </div>
  );
}
