import { t } from '@/shared/lib/i18n';
import { bindElement, derived } from '@/shared/lib/solid/dom';
import {
  ArrowUturnCcwLeft,
  ChartLine,
  CircleExclamation,
  Code,
  CodePullRequest,
  Folder,
  Gear,
  House,
  Link,
  Magnifier,
  Persons,
  Timeline,
  Xmark,
} from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import type { CommandPaletteVM } from '../../../model/command-palette/vm';
import { PaletteScopes } from './palette-scopes';

const icons = {
  link: Link,
  project: Folder,
  mr: CodePullRequest,
  issues: CircleExclamation,
  home: House,
  files: Code,
  pipelines: Timeline,
  team: Persons,
  analytics: ChartLine,
  settings: Gear,
};
export const CommandPalette = ({ model }: { model: CommandPaletteVM }) => {
  const activeId = derived(() =>
    model.activeOption ? `palette-option-${model.activeOption.id}` : undefined,
  );
  const groups = derived(() => model.groups);
  return (
    <GlassDialog
      ref={model.dialog}
      className="command-palette"
      aria-labelledby="command-palette-title"
      onKeyDown={(event) => {
        if (
          event.isComposing ||
          event.defaultPrevented ||
          event.ctrlKey ||
          event.metaKey ||
          event.altKey ||
          event.shiftKey
        )
          return;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          if (event.target === model.input.current)
            model.moveSelection(event.key === 'ArrowDown' ? 1 : -1);
          else model.input.current?.focus();
        } else if (
          !model.link &&
          event.target === model.input.current &&
          (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
        ) {
          event.preventDefault();
          model.moveScope(event.key === 'ArrowRight' ? 1 : -1);
        } else if (
          event.key === 'Enter' &&
          event.target === model.input.current
        ) {
          event.preventDefault();
          if (!event.repeat) model.activate();
        }
      }}
      onClose={(event) => {
        if (!event.currentTarget.open) model.reset();
      }}
    >
      <h2 id="command-palette-title" class="sr-only">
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
          aria-label={t('palette.title')}
          aria-expanded={groups.value.length > 0}
          aria-controls="palette-results"
          aria-autocomplete="list"
          aria-activedescendant={activeId.value}
          aria-invalid={Boolean(model.error)}
          aria-describedby="palette-status"
          autocomplete="off"
          autoCapitalize="none"
          spellcheck={false}
          value={model.link}
          placeholder={t(
            model.scope === 'files'
              ? 'palette.searchFiles'
              : model.scope === 'content'
                ? 'palette.searchContents'
                : 'palette.placeholder',
          )}
          onInput={(event) => model.setLink(event.target.value)}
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
      {!model.gitlabLink && <PaletteScopes model={model} />}
      <div class="palette-body">
        <div
          id="palette-results"
          role="listbox"
          aria-label={t('palette.results')}
          hidden={!groups.value.length}
        >
          {groups.value.map(({ title, items }) => (
            <div role="group" aria-labelledby={`palette-group-${title}`}>
              <p class="palette-group-label" id={`palette-group-${title}`}>
                {t(title)}
              </p>
              {items.map((option) => {
                const Icon = icons[option.kind];
                const active = `palette-option-${option.id}` === activeId.value;
                return (
                  <button
                    ref={(element) =>
                      bindElement(element, () =>
                        active ? model.revealOption : undefined,
                      )
                    }
                    id={`palette-option-${option.id}`}
                    role="option"
                    aria-selected={active}
                    class="palette-option"
                    type="button"
                    tabIndex={-1}
                    disabled={model.pending}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => model.activate(option)}
                  >
                    <Icon
                      className="size-4 shrink-0 text-fg-muted"
                      aria-hidden="true"
                    />
                    <span class="palette-option-label">
                      <span class="block truncate font-medium">
                        {option.title}
                      </span>
                      {option.detail && (
                        <span class="block truncate font-mono text-fg-muted text-xs">
                          {option.detail}
                        </span>
                      )}
                    </span>
                    {active && (
                      <ArrowUturnCcwLeft
                        className="size-3.5 shrink-0 text-fg-muted"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div id="palette-status" role="status">
          {model.error ? (
            <p class="palette-message palette-error">{model.error}</p>
          ) : model.searchError ? (
            <p class="palette-message palette-error">{model.searchError}</p>
          ) : model.pending || model.loading ? (
            <p class="palette-message">
              {t(model.pending ? 'navigation.opening' : 'common.loading')}
            </p>
          ) : model.searchHint ? (
            <p class="palette-message">{model.searchHint}</p>
          ) : !groups.value.length && model.link.trim() ? (
            <p class="palette-message">{t('palette.noResults')}</p>
          ) : null}
        </div>
      </div>
      <footer class="palette-footer">
        <span>{t('palette.hint')}</span>
        <span class="palette-keys" aria-hidden="true">
          <kbd>Tab</kbd> <kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd>{' '}
          <kbd>Enter</kbd> <kbd>Esc</kbd>
        </span>
      </footer>
    </GlassDialog>
  );
};
