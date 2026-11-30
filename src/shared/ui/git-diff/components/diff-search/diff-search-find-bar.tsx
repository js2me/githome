import { memo, type Ref } from 'react';
import { DiffSearchControls } from './diff-search-controls';

export const DiffSearchFindBar = memo(
  ({
    query,
    activeIndex,
    matchCount,
    inputRef,
    onQueryChange,
    onNext,
    onPrevious,
  }: {
    query: string;
    activeIndex: number;
    matchCount: number;
    inputRef: Ref<HTMLInputElement>;
    onQueryChange: (value: string) => void;
    onNext: () => void;
    onPrevious: () => void;
  }) => (
    <div className="git-diff-find-bar glass-overlay fixed top-[calc(var(--workbench-header-height,36px)+8px)] right-3 z-40 flex w-[min(22rem,calc(100vw-1.5rem))] items-center gap-1.5 rounded-lg px-2 py-1.5 sm:right-8">
      <DiffSearchControls
        query={query}
        activeIndex={activeIndex}
        matchCount={matchCount}
        inputRef={inputRef}
        onQueryChange={onQueryChange}
        onNext={onNext}
        onPrevious={onPrevious}
      />
    </div>
  ),
);
