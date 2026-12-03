import { observer } from 'mobx-react-lite';
import type { Ref } from 'react';
import { t } from '@/shared/lib/i18n';
import { DiffSearchInput } from './diff-search-input';

const diffSearchControlButtonClassName =
  'glass-control inline-flex size-6 shrink-0 items-center justify-center rounded-md text-xs';

export const DiffSearchControls = observer(
  ({
    query,
    activeIndex,
    matchCount,
    isSearching,
    inputRef,
    onQueryChange,
    onNext,
    onPrevious,
  }: {
    query: string;
    activeIndex: number;
    matchCount: number;
    isSearching: boolean;
    inputRef: Ref<HTMLInputElement>;
    onQueryChange: (value: string) => void;
    onNext: () => void;
    onPrevious: () => void;
  }) => {
    const status = !query.trim()
      ? ''
      : matchCount > 0
        ? `${activeIndex + 1} / ${matchCount}`
        : t(isSearching ? 'files.searching' : 'diff.noMatches');

    return (
      <>
        <DiffSearchInput
          query={query}
          inputRef={inputRef}
          onQueryChange={onQueryChange}
          onNext={onNext}
          onPrevious={onPrevious}
        />
        <span
          className="git-diff-find-status truncate text-[11px] text-fg-muted"
          role="status"
          title={status || undefined}
        >
          {status}
        </span>
        <button
          className={diffSearchControlButtonClassName}
          type="button"
          title={t('diff.previousMatchShiftEnter')}
          disabled={matchCount === 0}
          onClick={onPrevious}
        >
          ↑
        </button>
        <button
          className={diffSearchControlButtonClassName}
          type="button"
          title={t('diff.nextMatchEnter')}
          disabled={matchCount === 0}
          onClick={onNext}
        >
          ↓
        </button>
      </>
    );
  },
);
