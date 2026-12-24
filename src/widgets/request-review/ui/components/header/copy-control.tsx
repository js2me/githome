import { withPropsViewModel } from 'mobx-view-model-solid';
import { Dynamic } from 'solid-js/web';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { Check, Copy, Link, Xmark } from '@/shared/lib/solid/icons';
import { CopyControlVM } from '../../../model/copy-control';
import { actionClass } from './action-classes';
export const CopyControl = withPropsViewModel(CopyControlVM, ({ model }) => {
  const copyStatus = derived(() => model.clipboard.status);
  const actionLabel = derived(() =>
    model.payload.branch
      ? `${model.payload.label} ${model.payload.value}`
      : model.payload.label,
  );
  const feedback = derived(() =>
    copyStatus.value === 'copied'
      ? t('review.copied')
      : copyStatus.value === 'failed'
        ? t('review.couldNotCopy')
        : '',
  );
  const getIcon = () =>
    copyStatus.value === 'copied'
      ? Check
      : copyStatus.value === 'failed'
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
      aria-label={actionLabel.value}
      title={feedback.value || actionLabel.value}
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
          copyStatus.value === 'copied' && 'text-[var(--color-success-fg)]',
          copyStatus.value === 'failed' && 'text-[var(--color-danger-fg)]',
        )}
      />
      {!model.payload.branch && !model.payload.iconOnly && (
        <span
          class={
            model.payload.showLabel ? undefined : 'sr-only @md:not-sr-only'
          }
        >
          {feedback.value ||
            t(model.payload.showLabel ? 'common.copyLink' : 'review.link')}
        </span>
      )}
      <span class="sr-only" role="status">
        {feedback.value}
      </span>
    </button>
  );
});
