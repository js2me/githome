import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { ChevronLeft, ChevronRight } from '@/shared/lib/solid/icons';
import { GitDiffVM } from '../../../model/vm';

export const FilePager = (props: { footer?: boolean }) => {
  const model = useViewModel(GitDiffVM);
  const pager = model.pager;
  const title = (step: -1 | 1) => {
    const path = pager.adjacent(step)?.meta.searchFilePath;
    const keys = step === 1 ? 'J / ]' : 'K / [';
    const label = t(step === 1 ? 'reviewPaging.next' : 'reviewPaging.previous');
    return path ? `${label} (${keys})\n${path}` : label;
  };
  return (
    <div
      class="git-diff-pager flex items-center justify-center gap-2 text-xs"
      data-pager={props.footer ? 'bottom' : 'top'}
    >
      <button
        type="button"
        class="glass-control inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-md px-2 font-semibold disabled:opacity-40"
        data-page-step="previous"
        aria-label={t('reviewPaging.previous')}
        aria-keyshortcuts="k ["
        title={title(-1)}
        disabled={!pager.adjacent(-1)}
        onClick={() => pager.turn(-1)}
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        {props.footer && <span>{t('reviewPaging.previous')}</span>}
      </button>
      <span
        class="text-fg-muted tabular-nums"
        aria-live={props.footer ? 'off' : 'polite'}
        aria-atomic="true"
      >
        <span aria-hidden="true">
          {pager.index + 1} / {model.visibleFiles.length}
        </span>
        <span class="sr-only">
          {t('reviewPaging.count', {
            current: pager.index + 1,
            total: model.visibleFiles.length,
          })}
        </span>
      </span>
      <button
        type="button"
        class="glass-control inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-md px-2 font-semibold disabled:opacity-40"
        data-page-step="next"
        aria-label={t('reviewPaging.next')}
        aria-keyshortcuts="j ]"
        title={title(1)}
        disabled={!pager.adjacent(1)}
        onClick={() => pager.turn(1)}
      >
        {props.footer && <span>{t('reviewPaging.next')}</span>}
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
};
