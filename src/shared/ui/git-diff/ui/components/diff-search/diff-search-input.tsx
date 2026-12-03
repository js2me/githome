import { observer } from 'mobx-react-lite';
import type { Ref } from 'react';
import { t } from '@/shared/lib/i18n';

export const DiffSearchInput = observer(
  ({
    query,
    inputRef,
    onQueryChange,
    onNext,
    onPrevious,
  }: {
    query: string;
    inputRef: Ref<HTMLInputElement>;
    onQueryChange: (value: string) => void;
    onNext: () => void;
    onPrevious: () => void;
  }) => {
    return (
      <input
        ref={inputRef}
        className="glass-input min-w-0 flex-1 rounded-md px-2 py-1 font-mono text-xs"
        placeholder={t('diff.searchFilesAndCode')}
        aria-label={t('diff.searchFilesAndCode2')}
        type="search"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            if (event.shiftKey) {
              onPrevious();
            } else {
              onNext();
            }
          }
        }}
      />
    );
  },
);
