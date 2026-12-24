import { createUniqueId } from 'solid-js';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { bindElement, derived } from '@/shared/lib/solid/dom';
import { CodePullRequest, Magnifier, Xmark } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { SearchScopes } from '@/shared/ui/search-scopes/ui';
import { WorkbenchCommandTrigger } from '@/shared/ui/workbench/ui/components/command-trigger';
import type {
  GithubNavigation,
  GithubPaletteScope,
} from '../../../../model/github/navigation/inbox';

const labels: Record<GithubPaletteScope, MessageKey> = {
  requests: 'common.mergeRequests',
  files: 'common.files',
  content: 'files.contents',
};
export const GithubPullNavigation = ({
  model,
}: {
  model: GithubNavigation;
}) => {
  const title = createUniqueId();
  const results = createUniqueId();
  const options = derived(() => model.paletteOptions);
  const activeId = derived(() => model.currentPaletteOption?.id);
  const repositorySearch = derived(() =>
    model.paletteScope !== 'requests' ? model.repositorySearch : null,
  );
  const showingRecents = derived(
    () => !model.draft.trim() && options.value.length > 0,
  );
  const resultsLabel = derived(() =>
    t(showingRecents.value ? 'forge.recentPullRequests' : 'palette.results'),
  );
  return (
    <>
      <WorkbenchCommandTrigger onClick={model.openPalette} />
      <GlassDialog
        ref={model.dialog}
        className="command-palette"
        aria-labelledby={title}
        onClose={model.didClosePalette}
        onKeyDown={(event) => {
          if (
            event.isComposing ||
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
        <h2 id={title} class="sr-only">
          {t('palette.title')}
        </h2>
        <div class="palette-input-row">
          <Magnifier
            className="size-5 shrink-0 text-fg-muted"
            aria-hidden="true"
          />
          <input
            ref={(element) => bindElement(element, () => model.input)}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={options.value.length > 0}
            aria-controls={results}
            aria-activedescendant={activeId.value}
            aria-label={t('forge.jumpToPullRequest')}
            placeholder={t(
              model.paletteScope === 'files'
                ? 'palette.searchFiles'
                : model.paletteScope === 'content'
                  ? 'palette.searchContents'
                  : 'forge.jumpToPullRequest',
            )}
            value={model.draft}
            onInput={(event) => model.setDraft(event.target.value)}
            autocomplete="off"
            autoCapitalize="none"
            spellcheck={false}
          />
          <button
            type="button"
            class="palette-close"
            aria-label={t('common.close')}
            onClick={() => model.dialog.current?.close()}
          >
            <Xmark className="size-4" aria-hidden="true" />
          </button>
        </div>
        {model.paletteScopes.length > 1 && (
          <SearchScopes
            scopes={model.paletteScopes}
            value={model.paletteScope}
            labelFor={(scope) => t(labels[scope])}
            onChange={model.setPaletteScope}
            resultsId={results}
            focusInput={() => model.input.current?.focus()}
          />
        )}
        <div class="palette-body">
          {showingRecents.value && (
            <p class="palette-group-label mx-1.5">{resultsLabel.value}</p>
          )}
          <div
            id={results}
            role="listbox"
            aria-label={resultsLabel.value}
            hidden={!options.value.length}
          >
            {options.value.map((option) => {
              const selected = option.id === activeId.value;
              const Icon = option.recent ? CodePullRequest : Magnifier;
              return (
                <button
                  id={option.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  tabIndex={-1}
                  class="palette-option"
                  ref={(element) =>
                    bindElement(element, () =>
                      selected ? model.revealPaletteOption : undefined,
                    )
                  }
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={option.run}
                >
                  <Icon
                    className="size-4 shrink-0 text-fg-muted"
                    aria-hidden="true"
                  />
                  <span class="palette-option-label">
                    <span class="block truncate font-medium">
                      {option.title}
                    </span>
                    <span class="block truncate font-mono text-fg-muted text-xs">
                      {option.detail}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <div role="status">
            {repositorySearch.value?.error ? (
              <p class="palette-message palette-error">
                {repositorySearch.value.error}
              </p>
            ) : repositorySearch.value?.search.loading ? (
              <p class="palette-message">{t('common.loading')}</p>
            ) : repositorySearch.value?.search.hint ? (
              <p class="palette-message">
                {repositorySearch.value.search.hint}
              </p>
            ) : !options.value.length &&
              (!repositorySearch.value || model.draft.trim()) ? (
              <p class="palette-message">{t('palette.noResults')}</p>
            ) : null}
          </div>
        </div>
        <div class="palette-footer">
          <span class="palette-keys">
            <kbd>↑</kbd> <kbd>↓</kbd> <kbd>Enter</kbd> <kbd>Esc</kbd>
          </span>
        </div>
      </GlassDialog>
    </>
  );
};
