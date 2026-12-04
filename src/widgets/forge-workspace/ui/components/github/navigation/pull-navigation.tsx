import { CodePullRequest, Magnifier, Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { WorkbenchCommandTrigger } from '@/shared/ui/workbench/ui/components/command-trigger';
import type { GithubNavigation } from '../../../../model/github/navigation/inbox';

export const GithubPullNavigation = observer(
  ({ model }: { model: GithubNavigation }) => {
    const title = useId();
    const results = useId();
    const options = model.paletteOptions;
    const activeId = model.currentPaletteOption?.id;
    const showingRecents = !model.draft.trim() && options.length > 0;
    const resultsLabel = t(
      showingRecents ? 'forge.recentPullRequests' : 'palette.results',
    );
    return (
      <>
        <WorkbenchCommandTrigger onClick={model.openPalette} />
        <GlassDialog
          ref={model.dialog}
          className="command-palette"
          aria-labelledby={title}
          onKeyDown={(event) => {
            if (
              event.nativeEvent.isComposing ||
              event.defaultPrevented ||
              event.altKey ||
              event.ctrlKey ||
              event.metaKey ||
              event.shiftKey
            )
              return;
            if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
              event.preventDefault();
              if (event.target === model.input.current)
                model.movePaletteSelection(event.key === 'ArrowDown' ? 1 : -1);
              else model.input.current?.focus();
            } else if (
              event.key === 'Enter' &&
              event.target === model.input.current
            ) {
              event.preventDefault();
              if (!event.repeat) model.currentPaletteOption?.run();
            }
          }}
        >
          <h2 id={title} className="sr-only">
            {t('palette.title')}
          </h2>
          <div className="palette-input-row">
            <Magnifier className="size-5 shrink-0 text-fg-muted" aria-hidden />
            <input
              ref={model.input}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={options.length > 0}
              aria-controls={results}
              aria-activedescendant={activeId}
              aria-label={t('forge.jumpToPullRequest')}
              placeholder={t('forge.jumpToPullRequest')}
              value={model.draft}
              onChange={(event) => model.setDraft(event.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
            <button
              type="button"
              className="palette-close"
              aria-label={t('common.close')}
              onClick={() => model.dialog.current?.close()}
            >
              <Xmark className="size-4" aria-hidden />
            </button>
          </div>
          <div className="palette-body">
            {showingRecents && (
              <p className="palette-group-label mx-1.5">{resultsLabel}</p>
            )}
            <div
              id={results}
              role="listbox"
              aria-label={resultsLabel}
              hidden={!options.length}
            >
              {options.map((option) => {
                const selected = option.id === activeId;
                const Icon = option.recent ? CodePullRequest : Magnifier;
                return (
                  <button
                    key={option.id}
                    id={option.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    tabIndex={-1}
                    className="palette-option"
                    ref={selected ? model.revealPaletteOption : undefined}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={option.run}
                  >
                    <Icon
                      className="size-4 shrink-0 text-fg-muted"
                      aria-hidden
                    />
                    <span className="palette-option-label">
                      <span className="block truncate font-medium">
                        {option.title}
                      </span>
                      <span className="block truncate font-mono text-fg-muted text-xs">
                        {option.detail}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            {!options.length && (
              <p className="palette-message">{t('palette.noResults')}</p>
            )}
          </div>
          <div className="palette-footer">
            <span className="palette-keys">
              <kbd>↑</kbd> <kbd>↓</kbd> <kbd>Enter</kbd> <kbd>Esc</kbd>
            </span>
          </div>
        </GlassDialog>
      </>
    );
  },
);
