import { Check, Copy, Xmark } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { PipelineCopyButtonVM } from '../../model/copy-button';

export const PipelineCopyButton = withPropsViewModel(
  PipelineCopyButtonVM,
  ({ model }) => {
    const { label, className, iconOnly } = model.payload;
    const { status } = model.clipboard;
    const feedback =
      status === 'copied'
        ? t('review.copied')
        : status === 'failed'
          ? t('review.couldNotCopy')
          : '';
    const Icon =
      status === 'copied' ? Check : status === 'failed' ? Xmark : Copy;
    return (
      <button
        className={className}
        type="button"
        aria-label={label}
        title={iconOnly ? feedback || label : undefined}
        onClick={model.copy}
      >
        <Icon className="size-3.5" aria-hidden />
        {!iconOnly && (feedback || label)}
        <span className="sr-only" role="status">
          {feedback}
        </span>
      </button>
    );
  },
);
