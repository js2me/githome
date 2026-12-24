import { cn } from '@/shared/lib/cn';
import { getLocale } from '@/shared/lib/i18n';
import type { RepositoryCommit } from '@/shared/lib/repository-files/contracts';

const formatCommitDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString(getLocale(), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};
export const CommitRow = (_props: {
  commit: RepositoryCommit;
  isSelected: boolean;
  isHead: boolean;
  onSelect: () => void;
}) => {
  return (
    <button
      class={cn(
        'flex w-full flex-col gap-0.5 border-none px-3 py-2 text-left transition',
        _props.isSelected
          ? 'bg-brand-tint hover:bg-brand-selection'
          : 'bg-transparent hover:bg-slate-50 dark:hover:bg-slate-800',
      )}
      type="button"
      role="option"
      aria-selected={_props.isSelected}
      onClick={_props.onSelect}
    >
      <span class="flex min-w-0 items-center gap-2">
        <span
          class={cn(
            'shrink-0 font-mono text-xs',
            _props.isSelected
              ? 'font-semibold text-brand-ink'
              : 'text-slate-600 dark:text-slate-400',
          )}
        >
          {_props.commit.short_id}
        </span>
        {_props.isHead && (
          <span class="shrink-0 font-normal text-slate-400 text-xs">HEAD</span>
        )}
        <span
          class={cn(
            'min-w-0 truncate text-sm',
            _props.isSelected
              ? 'font-semibold text-brand-ink'
              : 'text-slate-800 dark:text-slate-200',
          )}
        >
          {_props.commit.title}
        </span>
      </span>
      <span class="truncate text-slate-500 text-xs">
        {_props.commit.author_name} ·{' '}
        {formatCommitDate(_props.commit.committed_date)}
      </span>
    </button>
  );
};
