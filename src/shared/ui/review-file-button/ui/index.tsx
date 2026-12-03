import { Check } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import type { FileReviewState } from '../model/vm';

export const ReviewFileButton = observer(
  ({ model }: { model: FileReviewState }) => {
    const { checked, saving, verifying, disabled, toggle } = model;
    const label = checked
      ? t('review.unmarkAsViewed')
      : t('review.markAsViewed');

    return (
      <button
        type="button"
        className={cn(
          'glass-control inline-flex size-7 shrink-0 items-center justify-center rounded-md disabled:opacity-60',
          checked &&
            'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300',
        )}
        aria-pressed={checked}
        data-diff-review-toggle=""
        aria-busy={saving || verifying || undefined}
        aria-label={label}
        title={label}
        disabled={disabled}
        onClick={toggle}
      >
        <Check width={14} height={14} aria-hidden />
      </button>
    );
  },
);
