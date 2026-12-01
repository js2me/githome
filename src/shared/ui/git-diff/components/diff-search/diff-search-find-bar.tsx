import { memo, type Ref } from 'react';
import { DiffSearchControls } from './diff-search-controls';

export const DiffSearchFindBar = memo(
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
  }) => (
    <div className="git-diff-find-bar glass-overlay fixed top-[calc(var(--workbench-header-height,36px)+8px)] z-40 flex items-center gap-1.5 rounded-lg px-2 py-1.5 sm:[--diff-find-gap:2rem]">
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
