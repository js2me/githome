import { Check, Copy, Link, Xmark } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { CopyControlVM } from '../../../model/copy-control';
import { actionClass } from './action-classes';

export const CopyControl = withPropsViewModel(CopyControlVM, ({ model }) => {
  const { value, label, branch, showLabel, iconOnly } = model.payload;
  const copyStatus = model.clipboard.status;
  const actionLabel = branch ? `${label} ${value}` : label;
  const feedback =
    copyStatus === 'copied'
      ? t('review.copied')
      : copyStatus === 'failed'
        ? t('review.couldNotCopy')
        : '';
  const Icon =
    copyStatus === 'copied'
      ? Check
      : copyStatus === 'failed'
        ? Xmark
        : branch || iconOnly
          ? Copy
          : Link;
  return (
    <button
      type="button"
      className={cn(
        actionClass,
        showLabel && 'shrink-0',
        branch && 'min-w-0 font-mono',
        branch === 'target' && 'max-w-[45%] shrink-0',
      )}
      aria-label={actionLabel}
      title={feedback || actionLabel}
      onClick={model.copy}
    >
      {branch && <span className="truncate">{value}</span>}
      <Icon
        aria-hidden="true"
        width={14}
        height={14}
        className={cn(
          'shrink-0',
          copyStatus === 'copied' && 'text-[var(--color-success-fg)]',
          copyStatus === 'failed' && 'text-[var(--color-danger-fg)]',
        )}
      />
      {!branch && !iconOnly && (
        <span className={showLabel ? undefined : 'sr-only @md:not-sr-only'}>
          {feedback || t(showLabel ? 'common.copyLink' : 'review.link')}
        </span>
      )}
      <span className="sr-only" role="status">
        {feedback}
      </span>
    </button>
  );
});
