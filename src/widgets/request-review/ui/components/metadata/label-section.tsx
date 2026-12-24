import { children, type JSX, mergeProps } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Pencil, Xmark } from '@/shared/lib/solid/icons';
import { LabelChip, type RequestLabel } from '@/shared/ui/label-chip/ui';
import './label-section.css';
export const RequestLabels = (_props: {
  labels: readonly RequestLabel[];
  onEdit?: () => void;
  addControl?: JSX.Element;
  onRemove?: (label: RequestLabel) => void;
  suggestions?: readonly RequestLabel[];
  onApplySuggestion?: (label: RequestLabel) => void;
  dialog?: boolean;
  expanded?: boolean;
  busy?: boolean;
  alongside?: (label: RequestLabel) => JSX.Element;
  children?: JSX.Element;
}) => {
  const _values = mergeProps({}, _props);
  const addControl = children(() => _values.addControl);
  return (
    <section class="min-w-0 space-y-1.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-semibold text-fg-muted text-sm">
          {t('mrMetadata.labels')}
        </h3>
        {_values.onEdit && (
          <button
            type="button"
            class="glass-control inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-xs"
            aria-haspopup={_values.dialog ? 'dialog' : undefined}
            aria-expanded={_values.expanded}
            aria-label={t('mrMetadata.editLabels')}
            disabled={_values.busy}
            onClick={_values.onEdit}
          >
            <Pencil className="size-3.5" aria-hidden="true" />
            {t('mrMetadata.edit')}
          </button>
        )}
      </div>
      {_values.labels.length || addControl() ? (
        <ul class="flex flex-wrap items-center gap-1.5 [container-type:inline-size]">
          {addControl() && <li>{addControl()}</li>}
          {_values.labels.map((label) => (
            <li class="relative mr-label-item flex min-w-0 max-w-full items-center gap-1">
              <LabelChip
                label={label}
                className={_values.onRemove ? 'pe-4' : undefined}
              />
              {_values.onRemove && (
                <button
                  type="button"
                  class="glass-control absolute end-0.5 top-1/2 mr-label-remove grid size-4 -translate-y-1/2 place-items-center rounded-full hover:text-[var(--color-danger-fg)]"
                  aria-label={t('mrMetadata.removeLabel', {
                    name: label.name,
                  })}
                  disabled={_values.busy}
                  onClick={() => _values.onRemove?.(label)}
                >
                  <Xmark className="size-3" aria-hidden="true" />
                </button>
              )}
              {_values.alongside?.(label)}
            </li>
          ))}
          {_values.onApplySuggestion &&
            (_values.suggestions ?? []).map((label) => (
              <li class="flex min-w-0 max-w-full">
                <button
                  type="button"
                  class="mr-label-suggestion min-w-0 cursor-pointer rounded-full text-left opacity-60 hover:opacity-100 focus-visible:opacity-100 disabled:cursor-not-allowed"
                  aria-label={t('mrMetadata.addLabel', {
                    name: label.name,
                  })}
                  disabled={_values.busy}
                  onClick={() => _values.onApplySuggestion?.(label)}
                >
                  <LabelChip label={label} />
                </button>
              </li>
            ))}
          {!_values.labels.length && !_values.suggestions?.length && (
            <li class="text-fg-muted text-xs">{t('mrMetadata.noLabels')}</li>
          )}
        </ul>
      ) : (
        <p class="text-fg-muted text-xs">{t('mrMetadata.noLabels')}</p>
      )}
      {_values.children}
    </section>
  );
};
