import { withPropsViewModel } from 'mobx-view-model-react';
import { useId } from 'react';
import { t } from '@/shared/lib/i18n';
import { PipelineRefInputVM } from '../../model/pipeline-ref-input';

export const PipelineRefInput = withPropsViewModel(
  PipelineRefInputVM,
  ({ model, list }) => {
    const id = useId();
    const label = t(
      list.state.latestByTag ? 'pipelines.tag' : 'pipelines.branchOrTag',
    );
    const { options, activeIndex } = model;
    const expanded = options.length > 0;
    const optionId = (index: number) => `${id}-option-${index}`;

    return (
      <div className="relative grid min-w-0 flex-1 gap-1.5">
        <label htmlFor={id} className="font-semibold text-fg-muted text-xs">
          {label}
        </label>
        <input
          id={id}
          className="glass-input h-9 min-w-0 rounded-lg px-3 text-fg-default text-sm"
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={expanded ? `${id}-options` : undefined}
          aria-activedescendant={
            activeIndex < 0 ? undefined : optionId(activeIndex)
          }
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={t(
            list.state.latestByTag
              ? 'pipelines.forExampleTag'
              : 'pipelines.forExampleMain',
          )}
          value={list.state.refSearch}
          onFocus={model.open}
          onClick={model.open}
          onBlur={model.close}
          onChange={(event) => {
            list.setRefSearch(event.target.value);
            model.open();
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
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
              const option = options[activeIndex];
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
        {expanded && (
          <div
            id={`${id}-options`}
            role="listbox"
            aria-label={label}
            className="pipeline-ref-options glass-overlay absolute inset-x-0 top-full z-30 mt-1 max-h-56 overflow-y-auto overscroll-contain rounded-lg p-1"
          >
            {options.map(({ key, kind, name }, index) => (
              <button
                key={key}
                id={optionId(index)}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={index === activeIndex}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-[var(--glass-hover)] aria-selected:bg-[var(--glass-selected)]"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => model.select(name, kind)}
              >
                <span className="min-w-0 truncate" title={name}>
                  {name}
                </span>
                <span className="shrink-0 text-fg-muted text-xs">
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
