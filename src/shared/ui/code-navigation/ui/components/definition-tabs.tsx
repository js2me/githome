import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import type { Preview, PreviewView } from '../../model/vm';

const tabs = ['definition', 'references'] as const;
export function DefinitionTabs(_props: {
  entry: Preview;
  panelId: string;
  select: (view: Exclude<PreviewView, 'usage'>) => void;
}) {
  const result = derived(() => _props.entry.referenceResult);
  return (
    <div
      class="code-navigation-tabs"
      role="tablist"
      aria-label={t('navigation.definition')}
    >
      {tabs.map((tab) => (
        <button
          type="button"
          class="code-navigation-tab"
          role="tab"
          aria-selected={_props.entry.view === tab}
          aria-controls={_props.panelId}
          id={`${_props.panelId}-${tab}`}
          tabIndex={_props.entry.view === tab ? 0 : -1}
          data-definition-tab={tab}
          onClick={() => _props.select(tab)}
          onKeyDown={(event) => {
            const next =
              event.key === 'Home'
                ? 'definition'
                : event.key === 'End'
                  ? 'references'
                  : event.key === 'ArrowLeft' || event.key === 'ArrowRight'
                    ? tab === 'definition'
                      ? 'references'
                      : 'definition'
                    : undefined;
            if (!next) return;
            event.preventDefault();
            _props.select(next);
            document.getElementById(`${_props.panelId}-${next}`)?.focus();
          }}
        >
          {t(
            tab === 'definition'
              ? 'navigation.definition'
              : 'navigation.references',
          )}
          {tab === 'references' &&
            result.value &&
            typeof result.value !== 'string' && (
              <span class="code-navigation-count tabular-nums">
                {result.value.references.length}
                {!result.value.complete && '+'}
              </span>
            )}
        </button>
      ))}
    </div>
  );
}
