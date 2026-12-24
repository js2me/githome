import { createUniqueId } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ArrowRight, ChevronDown, CodeCommits } from '@/shared/lib/solid/icons';
import type { MrCommits } from '../../../../model/changes/mr-commits';
import { MrCommitList } from '../workspace/mr-commit-list';
export function MrMergeCommitPreview(_props: {
  model: MrCommits;
  count: number | null;
  expanded: boolean;
  disabled: boolean;
  onToggle: () => void;
  onOpenCommits: () => void;
}) {
  const model = _props.model;
  const panelId = createUniqueId();
  return (
    <div class="mr-merge-commits">
      <button
        type="button"
        class="mr-merge-commits__toggle"
        aria-controls={panelId}
        aria-expanded={_props.expanded}
        disabled={_props.disabled}
        onClick={_props.onToggle}
      >
        <CodeCommits className="size-4 shrink-0" aria-hidden="true" />
        <span class="flex-1">
          {_props.count == null
            ? t('workbench.commits')
            : t('review.mergeCommitCount', {
                count: _props.count,
              })}
        </span>
        <ChevronDown
          className="mr-merge-commits__chevron size-3 shrink-0"
          aria-hidden="true"
        />
      </button>
      <div
        id={panelId}
        class="mr-merge-commits__panel"
        hidden={!_props.expanded}
      >
        {_props.expanded && (
          <>
            <MrCommitList model={model} disabled={_props.disabled} />
            <button
              type="button"
              class="flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 font-medium text-fg-link text-xs hover:bg-canvas-subtle disabled:cursor-default disabled:opacity-50"
              disabled={_props.disabled}
              onClick={_props.onOpenCommits}
            >
              {t('review.mergeOpenCommits')}
              <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
