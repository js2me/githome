import { t } from '@/shared/lib/i18n';
import type { Preview, PreviewView } from '../../model/vm';

const tabs = ['definition', 'references'] as const;

export function DefinitionTabs({
  entry,
  select,
  panelId,
}: {
  entry: Preview;
  panelId: string;
  select: (view: Exclude<PreviewView, 'usage'>) => void;
}) {
  const result = entry.referenceResult;
  return (
    <div
      className="code-navigation-tabs"
      role="tablist"
      aria-label={t('navigation.definition')}
    >
      {tabs.map((tab) => (
        <button
          key={tab}
          type="button"
          className="code-navigation-tab"
          role="tab"
          aria-selected={entry.view === tab}
          aria-controls={panelId}
          id={`${panelId}-${tab}`}
          tabIndex={entry.view === tab ? 0 : -1}
          data-definition-tab={tab}
          onClick={() => select(tab)}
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
            select(next);
            document.getElementById(`${panelId}-${next}`)?.focus();
          }}
        >
          {t(
            tab === 'definition'
              ? 'navigation.definition'
              : 'navigation.references',
          )}
          {tab === 'references' && result && typeof result !== 'string' && (
            <span className="code-navigation-count tabular-nums">
              {result.references.length}
              {!result.complete && '+'}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
