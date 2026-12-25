import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, createRenderEffect, onCleanup } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { DiffSearchVM } from '../../../model/diff-search';

const diffSearchControlButtonClassName =
  'glass-control inline-flex size-6 shrink-0 items-center justify-center rounded-md text-xs';

export function DiffSearchControls() {
  const model = useViewModel<DiffSearchVM>();

  const status = createMemo(() => {
    if (!model.query.trim()) return '';
    return model.matchCount > 0
      ? `${model.activeIndex + 1} / ${model.matchCount}`
      : t(model.isSearching ? 'files.searching' : 'diff.noMatches');
  });
  const attach = (element: HTMLInputElement) => {
    createRenderEffect(() => {
      const ref = model.inputRef;
      ref(element);
      onCleanup(() => ref(null));
    });
  };
  return (
    <>
      <input
        ref={attach}
        class="glass-input min-w-0 flex-1 rounded-md px-2 py-1 font-mono text-xs"
        placeholder={t('diff.searchFilesAndCode')}
        aria-label={t('diff.searchFilesAndCode2')}
        type="search"
        value={model.query}
        onInput={(event) => model.setQuery(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.isComposing) return;
          event.preventDefault();
          if (event.shiftKey) model.onPrevious();
          else model.onNext();
        }}
      />
      <span
        class="git-diff-find-status truncate text-[11px] text-fg-muted"
        role="status"
        title={status() || undefined}
      >
        {status()}
      </span>
      <button
        class={diffSearchControlButtonClassName}
        type="button"
        title={t('diff.previousMatchShiftEnter')}
        disabled={model.matchCount === 0}
        onClick={() => model.onPrevious()}
      >
        ↑
      </button>
      <button
        class={diffSearchControlButtonClassName}
        type="button"
        title={t('diff.nextMatchEnter')}
        disabled={model.matchCount === 0}
        onClick={() => model.onNext()}
      >
        ↓
      </button>
    </>
  );
}
