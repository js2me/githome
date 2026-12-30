import { withPropsViewModel } from 'mobx-view-model-solid';
import { mediaQuery } from 'mobx-web-api';
import { createUniqueId } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { PipelineRefInputVM } from '../../model/pipeline-ref-input';
export const PipelineRefInput = withPropsViewModel(
  PipelineRefInputVM,
  (props) => {
    const model = props.model;
    const id = createUniqueId();
    const label = () =>
      t(
        props.list.state.latestByTag
          ? 'pipelines.tag'
          : 'pipelines.branchOrTag',
      );
    const expanded = () => model.options.length > 0;
    const optionId = (index: number) => `${id}-option-${index}`;
    return (
      <div class="relative grid min-w-0 flex-1 gap-1.5">
        <label for={id} class="font-semibold text-fg-muted text-xs">
          {label()}
        </label>
        <input
          id={id}
          class="gh-input"
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded()}
          aria-controls={expanded() ? `${id}-options` : undefined}
          aria-activedescendant={
            model.activeIndex < 0 ? undefined : optionId(model.activeIndex)
          }
          autocomplete="off"
          autoCapitalize="none"
          spellcheck={false}
          placeholder={
            mediaQuery.match('(width < 480px)')
              ? props.list.state.latestByTag
                ? 'v1.0'
                : 'main'
              : t(
                  props.list.state.latestByTag
                    ? 'pipelines.forExampleTag'
                    : 'pipelines.forExampleMain',
                )
          }
          value={props.list.state.refSearch}
          onFocus={model.open}
          onClick={model.open}
          onBlur={model.close}
          onInput={(event) => {
            props.list.setRefSearch(event.target.value);
            model.open();
          }}
          onKeyDown={(event) => {
            if (event.isComposing) return;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              model.open();
              const index = model.moveSelection(
                event.key === 'ArrowDown' ? 1 : -1,
              );
              if (index >= 0) {
                document.getElementById(optionId(index))?.scrollIntoView({
                  block: 'nearest',
                });
              }
            } else if (event.key === 'Enter') {
              const option = model.options[model.activeIndex];
              if (option) {
                event.preventDefault();
                model.select(option.name, option.kind);
              } else {
                model.close();
              }
            } else if (event.key === 'Escape' && model.isOpen) {
              event.preventDefault();
              event.stopPropagation();
              model.close();
            }
          }}
        />
        {expanded() && (
          <div
            id={`${id}-options`}
            role="listbox"
            aria-label={label()}
            class="pipeline-ref-options glass-overlay absolute inset-x-0 top-full z-30 mt-1 max-h-56 overflow-y-auto overscroll-contain rounded-lg p-1"
          >
            {model.options.map(({ kind, name }, index) => (
              <button
                id={optionId(index)}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={index === model.activeIndex}
                class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-[var(--glass-hover)] aria-selected:bg-[var(--glass-selected)]"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => model.select(name, kind)}
              >
                <span class="min-w-0 truncate" title={name}>
                  {name}
                </span>
                <span class="shrink-0 text-fg-muted text-xs">
                  {t(kind === 'branches' ? 'files.branch' : 'pipelines.tag')}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  },
);
