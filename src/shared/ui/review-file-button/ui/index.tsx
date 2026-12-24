import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { Check } from '@/shared/lib/solid/icons';
import type { FileReviewState } from '../model/vm';
export const ReviewFileButton = ({ model }: { model: FileReviewState }) => {
  const label = derived(() =>
    model.checked ? t('review.unmarkAsViewed') : t('review.markAsViewed'),
  );
  return (
    <button
      type="button"
      class={cn(
        'glass-control inline-flex size-7 shrink-0 items-center justify-center rounded-md disabled:opacity-60',
        model.checked &&
          'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300',
      )}
      aria-pressed={model.checked}
      data-diff-review-toggle=""
      aria-busy={model.saving || model.verifying || undefined}
      aria-label={label.value}
      title={label.value}
      disabled={model.disabled}
      onClick={model.toggle}
    >
      <Check width={14} height={14} aria-hidden="true" />
    </button>
  );
};
