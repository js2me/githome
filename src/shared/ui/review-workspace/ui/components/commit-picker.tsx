import { CodeCommits } from '@gravity-ui/icons';
import type { ReactNode, Ref } from 'react';
import { t } from '@/shared/lib/i18n';

export function ReviewCommitPicker({
  pickerRef,
  selected,
  onOpen,
  onReset,
  children,
}: {
  pickerRef: Ref<HTMLDetailsElement>;
  selected: string | null;
  onOpen?: () => void;
  onReset: () => void;
  children: ReactNode;
}) {
  return (
    <details
      ref={pickerRef}
      className="mr-commit-picker"
      onToggle={(event) => {
        if (event.currentTarget.open) onOpen?.();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !event.currentTarget.open) return;
        event.preventDefault();
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary')?.focus();
      }}
    >
      <summary className="glass-control rounded-md px-2 py-0.5 text-xs">
        <CodeCommits className="size-3.5 shrink-0" aria-hidden />
        {selected ?? t('workbench.commits')}
      </summary>
      <div className="glass-overlay mr-commit-menu">
        <button
          type="button"
          className="mr-commit-row"
          aria-current={selected === null ? 'true' : undefined}
          onClick={onReset}
        >
          {t('workbench.allChanges')}
        </button>
        {children}
      </div>
    </details>
  );
}
