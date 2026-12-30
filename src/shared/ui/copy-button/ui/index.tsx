import { withPropsViewModel } from 'mobx-view-model-solid';
import { createEffect, on } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { Check, Copy, Xmark } from '@/shared/lib/solid/icons';
import { CopyButtonVM } from '../model/vm';
export const CopyButton = withPropsViewModel(CopyButtonVM, ({ model }) => {
  createEffect(
    on(
      () => model.payload.value,
      () => model.clipboard.reset(),
      { defer: true },
    ),
  );
  const label = () => model.payload.label ?? t('common.copyLink');
  const feedback = () =>
    model.clipboard.status === 'copied'
      ? t('review.copied')
      : model.clipboard.status === 'failed'
        ? t('review.couldNotCopy')
        : '';
  return (
    <button
      class={model.payload.className}
      type="button"
      aria-label={model.payload.ariaLabel ?? label()}
      title={
        model.payload.iconOnly || model.payload.ariaLabel
          ? feedback() || model.payload.ariaLabel || label()
          : undefined
      }
      onClick={model.copy}
    >
      {!feedback() && model.payload.icon ? (
        model.payload.icon
      ) : (
        <Dynamic
          component={
            model.clipboard.status === 'copied'
              ? Check
              : model.clipboard.status === 'failed'
                ? Xmark
                : Copy
          }
          className="size-3.5"
          aria-hidden="true"
        />
      )}
      {!model.payload.iconOnly && (feedback() || label())}
      <span class="sr-only" role="status">
        {feedback()}
      </span>
    </button>
  );
});
