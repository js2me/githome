import { withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo, mergeProps } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Check, Copy, Xmark } from '@/shared/lib/solid/icons';
import { CopyButtonVM } from '../model/vm';
export const CopyButton = withPropsViewModel(CopyButtonVM, ({ model }) => {
  const values = mergeProps(
    {
      label: t('common.copyLink'),
    },
    () => model.payload,
  );
  const feedback = createMemo(() =>
    model.clipboard.status === 'copied'
      ? t('review.copied')
      : model.clipboard.status === 'failed'
        ? t('review.couldNotCopy')
        : '',
  );
  const Icon =
    model.clipboard.status === 'copied'
      ? Check
      : model.clipboard.status === 'failed'
        ? Xmark
        : Copy;
  return (
    <button
      class={values.className}
      type="button"
      aria-label={values.ariaLabel ?? values.label}
      title={
        values.iconOnly || values.ariaLabel
          ? feedback() || values.ariaLabel || values.label
          : undefined
      }
      onClick={model.copy}
    >
      {!feedback() && values.icon ? (
        values.icon
      ) : (
        <Icon className="size-3.5" aria-hidden="true" />
      )}
      {!values.iconOnly && (feedback() || values.label)}
      <span class="sr-only" role="status">
        {feedback()}
      </span>
    </button>
  );
});
