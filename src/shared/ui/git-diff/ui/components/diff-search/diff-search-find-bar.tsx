import { memo, type Ref } from 'react';
import { DiffSearchControls } from './diff-search-controls';

export const DiffSearchFindBar = memo(
  ({
    open,
    inlineOnTouch,
    query,
    activeIndex,
    matchCount,
    isSearching,
    inputRef,
    onQueryChange,
    onNext,
    onPrevious,
  }: {
    open: boolean;
    inlineOnTouch?: boolean;
    query: string;
    activeIndex: number;
    matchCount: number;
    isSearching: boolean;
    inputRef: Ref<HTMLInputElement>;
    onQueryChange: (value: string) => void;
    onNext: () => void;
    onPrevious: () => void;
  }) => (
    <div
      className="git-diff-find-bar glass-overlay fixed top-[calc(var(--workbench-header-height,36px)+8px)] z-40 hidden items-center gap-1.5 rounded-lg px-2 py-1.5 data-[open]:flex sm:[--diff-find-gap:2rem]"
      data-open={open || undefined}
      data-inline-on-touch={inlineOnTouch || undefined}
      data-has-query={Boolean(query) || undefined}
    >
      <DiffSearchControls
        query={query}
        activeIndex={activeIndex}
        matchCount={matchCount}
        isSearching={isSearching}
        inputRef={inputRef}
        onQueryChange={onQueryChange}
        onNext={onNext}
        onPrevious={onPrevious}
      />
    </div>
  ),
);
