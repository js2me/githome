import { createMemo } from 'solid-js';
import { bindElement } from '@/shared/lib/solid/dom';
import './styles.css';
import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { Magnifier } from '@/shared/lib/solid/icons';
import { FileFindVM } from '../../../model/files/file-find-vm';

const buttonClass =
  'glass-control shrink-0 rounded-md px-2 py-1 text-xs disabled:opacity-40';
export const FileFind = withPropsViewModel(FileFindVM, ({ model }) => {
  const label = createMemo(() => t('files.findInFile'));
  return (
    <>
      <button
        aria-expanded={model.isOpen}
        aria-label={label()}
        aria-keyshortcuts="Control+F Meta+F"
        class="glass-control inline-flex min-h-7 items-center gap-1.5 rounded-md px-2 font-medium text-xs [@media(pointer:coarse)]:min-h-11"
        onClick={model.toggle}
        ref={(element) => bindElement(element, () => model.trigger)}
        title={`${label()} (Ctrl/⌘+F)`}
        type="button"
      >
        <Magnifier className="size-4 shrink-0" aria-hidden="true" />
        {label()}
      </button>
      {model.isOpen && (
        <div
          class="glass-overlay absolute inset-x-2 top-full z-10 mt-1 flex flex-wrap items-center gap-2 rounded-lg p-2 sm:start-auto"
          data-file-find-panel=""
        >
          <input
            aria-label={label()}
            class="glass-input w-36 rounded-md px-2 py-1 text-sm"
            onInput={(event) => model.setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.isComposing) return;
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                model.close();
              } else if (event.key === 'Enter') {
                event.preventDefault();
                model.move(event.shiftKey ? -1 : 1);
              }
            }}
            placeholder={label()}
            ref={(element) => bindElement(element, () => model.input)}
            type="search"
            value={model.query}
          />
          <output class="text-fg-muted text-xs" aria-live="polite">
            {model.payload.ready &&
              !model.isSearching &&
              model.query.trim() &&
              (model.matchCount
                ? `${model.index + 1}/${model.matchCount}`
                : t('files.noMatchesFound'))}
          </output>
          <button
            aria-label={t('diff.previousMatchShiftEnter')}
            title={t('diff.previousMatchShiftEnter')}
            class={buttonClass}
            disabled={model.isSearching || !model.matchCount}
            onClick={() => model.move(-1)}
            type="button"
          >
            ↑
          </button>
          <button
            aria-label={t('diff.nextMatchEnter')}
            title={t('diff.nextMatchEnter')}
            class={buttonClass}
            disabled={model.isSearching || !model.matchCount}
            onClick={() => model.move(1)}
            type="button"
          >
            ↓
          </button>
        </div>
      )}
    </>
  );
});
