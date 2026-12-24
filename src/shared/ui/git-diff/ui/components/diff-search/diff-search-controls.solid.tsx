/** @jsxImportSource solid-js */
import { createMemo, createRenderEffect, onCleanup } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { DiffSearchVM } from '../../../model/diff-search';

const diffSearchControlButtonClassName =
  'glass-control inline-flex size-6 shrink-0 items-center justify-center rounded-md text-xs';

export function DiffSearchControls(props: { payload: DiffSearchVM }) {
  const status = createMemo(() => {
    const model = props.payload;
    if (!model.query.trim()) return '';
    return model.matchCount > 0
      ? `${model.activeIndex + 1} / ${model.matchCount}`
      : t(model.isSearching ? 'files.searching' : 'diff.noMatches');
  });
  const attach = (element: HTMLInputElement) => {
    createRenderEffect(() => {
      const ref = props.payload.inputRef;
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
        value={props.payload.query}
        onInput={(event) => props.payload.setQuery(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.isComposing) return;
          event.preventDefault();
          if (event.shiftKey) props.payload.onPrevious();
          else props.payload.onNext();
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
        disabled={props.payload.matchCount === 0}
        onClick={() => props.payload.onPrevious()}
      >
        ↑
      </button>
      <button
        class={diffSearchControlButtonClassName}
        type="button"
        title={t('diff.nextMatchEnter')}
        disabled={props.payload.matchCount === 0}
        onClick={() => props.payload.onNext()}
      >
        ↓
      </button>
    </>
  );
}
