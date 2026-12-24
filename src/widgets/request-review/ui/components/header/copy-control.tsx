import { withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { Check, Copy, Link, Xmark } from '@/shared/lib/solid/icons';
import { CopyControlVM } from '../../../model/copy-control';
import { actionClass } from './action-classes';
export const CopyControl = withPropsViewModel(CopyControlVM, ({ model }) => {
  const actionLabel = () =>
    model.payload.branch
      ? `${model.payload.label} ${model.payload.value}`
      : model.payload.label;
  const feedback = createMemo(() =>
    model.clipboard.status === 'copied'
      ? t('review.copied')
      : model.clipboard.status === 'failed'
        ? t('review.couldNotCopy')
        : '',
  );
  const getIcon = () =>
    model.clipboard.status === 'copied'
      ? Check
      : model.clipboard.status === 'failed'
        ? Xmark
        : model.payload.branch || model.payload.iconOnly
          ? Copy
          : Link;
  return (
    <button
      type="button"
      class={cn(
        actionClass,
        model.payload.showLabel && 'shrink-0',
        model.payload.branch && 'min-w-0 font-mono',
        model.payload.branch === 'target' && 'max-w-[45%] shrink-0',
      )}
      aria-label={actionLabel()}
      title={feedback() || actionLabel()}
      onClick={model.copy}
    >
      {model.payload.branch && (
        <span class="truncate">{model.payload.value}</span>
      )}
      <Dynamic
        component={getIcon()}
        aria-hidden="true"
        width={14}
        height={14}
        className={cn(
          'shrink-0',
          model.clipboard.status === 'copied' &&
            'text-[var(--color-success-fg)]',
          model.clipboard.status === 'failed' &&
            'text-[var(--color-danger-fg)]',
        )}
      />
      {!model.payload.branch && !model.payload.iconOnly && (
        <span
          class={
            model.payload.showLabel ? undefined : 'sr-only @md:not-sr-only'
          }
        >
          {feedback() ||
            t(model.payload.showLabel ? 'common.copyLink' : 'review.link')}
        </span>
      )}
      <span class="sr-only" role="status">
        {feedback()}
      </span>
    </button>
  );
});
