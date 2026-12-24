import { withPropsViewModel } from 'mobx-view-model-solid';
import { mergeProps } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { Check, Copy, Xmark } from '@/shared/lib/solid/icons';
import { CopyButtonVM } from '../model/vm';
export const CopyButton = withPropsViewModel(CopyButtonVM, ({ model }) => {
  const _values = mergeProps(
    {
      label: t('common.copyLink'),
    },
    () => model.payload,
  );
  const feedback = derived(() =>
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
      class={_values.className}
      type="button"
      aria-label={_values.ariaLabel ?? _values.label}
      title={
        _values.iconOnly || _values.ariaLabel
          ? feedback.value || _values.ariaLabel || _values.label
          : undefined
      }
      onClick={model.copy}
    >
      {!feedback.value && _values.icon ? (
        _values.icon
      ) : (
        <Icon className="size-3.5" aria-hidden="true" />
      )}
      {!_values.iconOnly && (feedback.value || _values.label)}
      <span class="sr-only" role="status">
        {feedback.value}
      </span>
    </button>
  );
});
