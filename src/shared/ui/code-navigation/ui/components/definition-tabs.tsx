import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { Preview, PreviewView } from '../../model/vm';

const tabs = ['definition', 'references'] as const;
export function DefinitionTabs(props: {
  entry: Preview;
  panelId: string;
  select: (view: Exclude<PreviewView, 'usage'>) => void;
}) {
  return (
    <div
      class="code-navigation-tabs"
      role="tablist"
      aria-label={t('navigation.definition')}
    >
      <For each={tabs}>
        {(tab) => (
          <button
            type="button"
            class="code-navigation-tab"
            role="tab"
            aria-selected={props.entry.view === tab}
            aria-controls={props.panelId}
            id={`${props.panelId}-${tab}`}
            tabIndex={props.entry.view === tab ? 0 : -1}
            data-definition-tab={tab}
            onClick={() => props.select(tab)}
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
              props.select(next);
              document.getElementById(`${props.panelId}-${next}`)?.focus();
            }}
          >
            {t(
              tab === 'definition'
                ? 'navigation.definition'
                : 'navigation.references',
            )}
            {tab === 'references' &&
              props.entry.referenceResult &&
              typeof props.entry.referenceResult !== 'string' && (
                <span class="code-navigation-count tabular-nums">
                  {props.entry.referenceResult.references.length}
                  {!props.entry.referenceResult.complete && '+'}
                </span>
              )}
          </button>
        )}
      </For>
    </div>
  );
}
