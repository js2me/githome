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
} from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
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

export const CommandPalette = observer(
  ({ model }: { model: CommandPaletteVM }) => {
    const activeId = model.activeOption
      ? `palette-option-${model.activeOption.id}`
      : undefined;
    const groups = model.groups;
    return (
      <GlassDialog
        ref={model.dialog}
        className="command-palette"
        aria-labelledby="command-palette-title"
        onKeyDown={(event) => {
          if (
            event.nativeEvent.isComposing ||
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
        <h2 id="command-palette-title" className="sr-only">
          {t('palette.title')}
        </h2>
        <div className="palette-input-row">
          <Magnifier className="size-5 shrink-0 text-fg-muted" aria-hidden />
          <input
            ref={model.input}
            role="combobox"
            aria-label={t('palette.title')}
            aria-expanded={groups.length > 0}
            aria-controls="palette-results"
            aria-autocomplete="list"
            aria-activedescendant={activeId}
            aria-invalid={Boolean(model.error)}
            aria-describedby="palette-status"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            readOnly={model.pending}
            value={model.link}
            placeholder={t(
              model.scope === 'files'
                ? 'palette.searchFiles'
                : model.scope === 'content'
                  ? 'palette.searchContents'
                  : 'palette.placeholder',
            )}
            onChange={(event) => model.setLink(event.target.value)}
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
        {!model.gitlabLink && <PaletteScopes model={model} />}
        <div className="palette-body">
          <div
            id="palette-results"
            role="listbox"
            aria-label={t('palette.results')}
            hidden={!groups.length}
          >
            {groups.map(({ title, items }) => (
              <div
                key={title}
                role="group"
                aria-labelledby={`palette-group-${title}`}
              >
                <p
                  className="palette-group-label"
                  id={`palette-group-${title}`}
                >
                  {t(title)}
                </p>
                {items.map((option) => {
                  const Icon = icons[option.kind];
                  const active = `palette-option-${option.id}` === activeId;
                  return (
                    <button
                      key={option.id}
                      ref={active ? model.revealOption : undefined}
                      id={`palette-option-${option.id}`}
                      role="option"
                      aria-selected={active}
                      className="palette-option"
                      type="button"
                      tabIndex={-1}
                      disabled={model.pending}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => model.activate(option)}
                    >
                      <Icon
                        className="size-4 shrink-0 text-fg-muted"
                        aria-hidden
                      />
                      <span className="palette-option-label">
                        <span className="block truncate font-medium">
                          {option.title}
                        </span>
                        {option.detail && (
                          <span className="block truncate font-mono text-fg-muted text-xs">
                            {option.detail}
                          </span>
                        )}
                      </span>
                      {active && (
                        <ArrowUturnCcwLeft
                          className="size-3.5 shrink-0 text-fg-muted"
                          aria-hidden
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
              <p className="palette-message palette-error">{model.error}</p>
            ) : model.searchError ? (
              <p className="palette-message palette-error">
                {model.searchError}
              </p>
            ) : model.pending || model.loading ? (
              <p className="palette-message">
                {t(model.pending ? 'navigation.opening' : 'common.loading')}
              </p>
            ) : model.searchHint ? (
              <p className="palette-message">{model.searchHint}</p>
            ) : !groups.length && model.link.trim() ? (
              <p className="palette-message">{t('palette.noResults')}</p>
            ) : null}
          </div>
        </div>
        <footer className="palette-footer">
          <span>{t('palette.hint')}</span>
          <span className="palette-keys" aria-hidden>
            <kbd>Tab</kbd> <kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd>{' '}
            <kbd>Enter</kbd> <kbd>Esc</kbd>
          </span>
        </footer>
      </GlassDialog>
    );
  },
);
