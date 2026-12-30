import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { ArrowRightArrowLeft } from '@/shared/lib/solid/icons';
import { MergeRequestDetailVM } from '../../../model/merge-request-detail';

export const DiffReviewOptions = () => {
  const model = useViewModel(MergeRequestDetailVM);
  const { gitDiff: diff } = model.parentViewModel.mrInfo;
  const picker = model.comparisonPicker;
  return (
    <div
      class="ms-auto flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5"
      data-mr-diff-options
    >
      {diff.versions.length > 1 && (
        <button
          type="button"
          class="gh-btn gh-btn-sm [@media(pointer:coarse)]:min-h-11"
          data-compare-pushes
          aria-haspopup="dialog"
          onClick={picker.open}
        >
          <ArrowRightArrowLeft aria-hidden="true" />
          {picker.title}
        </button>
      )}
      {diff.comparing && (
        <button
          type="button"
          class="gh-btn gh-btn-sm gh-btn-quiet [@media(pointer:coarse)]:min-h-11"
          data-exit-comparison
          onClick={() => model.selectVersion(null)}
        >
          {t('reviewCompare.reset')}
        </button>
      )}
      <label class="inline-flex min-h-7 cursor-pointer items-center gap-2 text-fg-muted text-xs [@media(pointer:coarse)]:min-h-11">
        <input
          type="checkbox"
          class="size-4 shrink-0 accent-brand"
          data-hide-whitespace
          checked={diff.ignoreWhitespace}
          onChange={model.toggleWhitespace}
        />
        {t('reviewCompare.hideWhitespace')}
      </label>
    </div>
  );
};
