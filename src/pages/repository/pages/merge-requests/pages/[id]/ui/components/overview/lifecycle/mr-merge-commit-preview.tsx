import { ArrowRight, ChevronDown, CodeCommits } from '@gravity-ui/icons';
import { useId } from 'react';
import { t } from '@/shared/lib/i18n';
import type { MrCommits } from '../../../../model/changes/mr-commits';
import { MrCommitList } from '../workspace/mr-commit-list';

export function MrMergeCommitPreview({
  model,
  count,
  expanded,
  disabled,
  onToggle,
  onOpenCommits,
}: {
  model: MrCommits;
  count: number | null;
  expanded: boolean;
  disabled: boolean;
  onToggle: () => void;
  onOpenCommits: () => void;
}) {
  const panelId = useId();
  return (
    <div className="mr-merge-commits">
      <button
        type="button"
        className="mr-merge-commits__toggle"
        aria-controls={panelId}
        aria-expanded={expanded}
        disabled={disabled}
        onClick={onToggle}
      >
        <CodeCommits className="size-4 shrink-0" aria-hidden />
        <span className="flex-1">
          {count == null
            ? t('workbench.commits')
            : t('review.mergeCommitCount', { count })}
        </span>
        <ChevronDown
          className="mr-merge-commits__chevron size-3 shrink-0"
          aria-hidden
        />
      </button>
      <div id={panelId} className="mr-merge-commits__panel" hidden={!expanded}>
        {expanded && (
          <>
            <MrCommitList model={model} disabled={disabled} />
            <button
              type="button"
              className="flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 font-medium text-fg-link text-xs hover:bg-canvas-subtle disabled:cursor-default disabled:opacity-50"
              disabled={disabled}
              onClick={onOpenCommits}
            >
              {t('review.mergeOpenCommits')}
              <ArrowRight className="size-3.5 shrink-0" aria-hidden />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
