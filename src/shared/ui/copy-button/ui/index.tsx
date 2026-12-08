import { Check, Copy, Xmark } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { CopyButtonVM } from '../model/vm';

export const CopyButton = withPropsViewModel(CopyButtonVM, ({ model }) => {
  const {
    label = t('common.copyLink'),
    ariaLabel,
    className,
    icon,
    iconOnly,
  } = model.payload;
  const { status } = model.clipboard;
  const feedback =
    status === 'copied'
      ? t('review.copied')
      : status === 'failed'
        ? t('review.couldNotCopy')
        : '';
  const Icon = status === 'copied' ? Check : status === 'failed' ? Xmark : Copy;
  return (
    <button
      className={className}
      type="button"
      aria-label={ariaLabel ?? label}
      title={iconOnly || ariaLabel ? feedback || ariaLabel || label : undefined}
      onClick={model.copy}
    >
      {!feedback && icon ? icon : <Icon className="size-3.5" aria-hidden />}
      {!iconOnly && (feedback || label)}
      <span className="sr-only" role="status">
        {feedback}
      </span>
    </button>
  );
});
