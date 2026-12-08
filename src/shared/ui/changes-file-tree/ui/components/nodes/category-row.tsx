import { ChevronRight, Eye, EyeSlash } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { cn } from '@/shared/lib/cn';
import type { ChangeFileCategory } from '@/shared/lib/file-tree/change-file-category';
import { getReviewFileGroupLabel } from '@/shared/lib/file-tree/grouping/preferences';
import { t } from '@/shared/lib/i18n';

export const CategoryRow = observer(
  ({
    category,
    count,
    expanded,
    hidden,
    onToggleExpanded,
    onToggleVisibility,
  }: {
    category: ChangeFileCategory;
    count?: number;
    expanded: boolean;
    hidden: boolean;
    onToggleExpanded: () => void;
    onToggleVisibility: () => void;
  }) => {
    const label = getReviewFileGroupLabel(category);
    const visibilityLabel = t(
      hidden ? 'review.showFileGroup' : 'review.hideFileGroup',
      { group: label },
    );
    const VisibilityIcon = hidden ? EyeSlash : Eye;

    return (
      <div
        className={cn(
          'changes-file-tree__category',
          hidden && 'changes-file-tree__category--hidden',
        )}
      >
        <button
          className="changes-file-tree__category-expand"
          type="button"
          disabled={hidden}
          aria-expanded={expanded && !hidden}
          onClick={onToggleExpanded}
        >
          <ChevronRight
            className="changes-file-tree__category-chevron"
            width={14}
            height={14}
            aria-hidden
          />
          <span className="changes-file-tree__row-label" title={label}>
            {label}
          </span>
          <span className="changes-file-tree__count">{count}</span>
        </button>
        <button
          className="changes-file-tree__category-visibility"
          type="button"
          aria-label={visibilityLabel}
          title={visibilityLabel}
          onClick={onToggleVisibility}
        >
          <VisibilityIcon width={16} height={16} aria-hidden />
        </button>
      </div>
    );
  },
);
