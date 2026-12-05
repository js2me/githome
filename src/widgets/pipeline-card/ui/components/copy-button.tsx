import { Check, Copy, Xmark } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { PipelineCopyButtonVM } from '../../model/copy-button';

export const PipelineCopyButton = withPropsViewModel(
  PipelineCopyButtonVM,
  ({ model }) => {
    const { label, className, compactLabel } = model.payload;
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
        title={compactLabel ? label : undefined}
        onClick={model.copy}
      >
        {compactLabel ? (
          <span className="inline-grid place-items-center" aria-hidden>
            <span
              className={feedback ? 'invisible col-start-1 row-start-1' : ''}
            >
              {compactLabel}
            </span>
            {feedback && <Icon className="col-start-1 row-start-1 size-3" />}
          </span>
        ) : (
          <>
            <Icon className="size-3.5" aria-hidden />
            {feedback || label}
          </>
        )}
        <span className="sr-only" role="status">
          {feedback}
        </span>
      </button>
    );
  },
);
