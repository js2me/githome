/** @jsxImportSource solid-js */
import chevron from '@gravity-ui/icons/svgs/chevron-right.svg?inline';
import eye from '@gravity-ui/icons/svgs/eye.svg?inline';
import eyeSlash from '@gravity-ui/icons/svgs/eye-slash.svg?inline';
import type { ChangeFileCategory } from '@/shared/lib/file-tree/change-file-category';
import { getReviewFileGroupLabel } from '@/shared/lib/file-tree/grouping/preferences';
import { t } from '@/shared/lib/i18n';
import { Icon } from '../icon.solid';

export function CategoryRow(props: {
  category: ChangeFileCategory;
  count?: number;
  expanded: boolean;
  hidden: boolean;
  onToggleExpanded: () => void;
  onToggleVisibility: () => void;
}) {
  const label = () => getReviewFileGroupLabel(props.category);
  const visibilityLabel = () =>
    t(props.hidden ? 'review.showFileGroup' : 'review.hideFileGroup', {
      group: label(),
    });
  return (
    <div
      class="changes-file-tree__category"
      classList={{ 'changes-file-tree__category--hidden': props.hidden }}
    >
      <button
        class="changes-file-tree__category-expand"
        type="button"
        disabled={props.hidden}
        aria-expanded={props.expanded && !props.hidden}
        onClick={props.onToggleExpanded}
      >
        <Icon
          class="changes-file-tree__category-chevron"
          src={chevron}
          size={14}
        />
        <span class="changes-file-tree__row-label" title={label()}>
          {label()}
        </span>
        <span class="changes-file-tree__count">{props.count}</span>
      </button>
      <button
        class="changes-file-tree__category-visibility"
        type="button"
        aria-label={visibilityLabel()}
        title={visibilityLabel()}
        onClick={props.onToggleVisibility}
      >
        <Icon src={props.hidden ? eyeSlash : eye} />
      </button>
    </div>
  );
}
