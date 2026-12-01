import { Pencil, Plus, Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { t } from '@/shared/lib/i18n';
import { LabelChip, type RequestLabel } from './label-chip';
import './label-section.css';

export const RequestLabels = observer(
  ({
    labels,
    onEdit,
    onAdd,
    onRemove,
    suggestions = [],
    onApplySuggestion,
    dialog,
    expanded,
    busy,
    alongside,
    children,
  }: {
    labels: readonly RequestLabel[];
    onEdit?: () => void;
    onAdd?: () => void;
    onRemove?: (label: RequestLabel) => void;
    suggestions?: readonly RequestLabel[];
    onApplySuggestion?: (label: RequestLabel) => void;
    dialog?: boolean;
    expanded?: boolean;
    busy?: boolean;
    alongside?: (label: RequestLabel) => ReactNode;
    children?: ReactNode;
  }) => (
    <section className="min-w-0 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-fg-muted text-sm">
          {t('mrMetadata.labels')}
        </h3>
        {onEdit && (
          <button
            type="button"
            className="glass-control inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-xs"
            aria-haspopup={dialog ? 'dialog' : undefined}
            aria-expanded={expanded}
            aria-label={t('mrMetadata.editLabels')}
            disabled={busy}
            onClick={onEdit}
          >
            <Pencil className="size-3.5" aria-hidden />
            {t('mrMetadata.edit')}
          </button>
        )}
      </div>
      {labels.length || onAdd ? (
        <ul className="flex flex-wrap items-center gap-1.5">
          {onAdd && (
            <li>
              <button
                type="button"
                className="glass-control grid size-8 place-items-center rounded-full"
                aria-haspopup={dialog ? 'dialog' : undefined}
                aria-label={t('mrMetadata.addLabels')}
                title={t('mrMetadata.addLabels')}
                disabled={busy}
                onClick={onAdd}
              >
                <Plus className="size-4" aria-hidden />
              </button>
            </li>
          )}
          {labels.map((label) => (
            <li
              key={label.name}
              className="relative mr-label-item flex min-w-0 max-w-full items-center gap-1"
            >
              <LabelChip
                label={label}
                className={onRemove ? 'pe-4' : undefined}
              />
              {onRemove && (
                <button
                  type="button"
                  className="glass-control absolute end-0.5 top-1/2 mr-label-remove grid size-4 -translate-y-1/2 place-items-center rounded-full hover:text-[var(--color-danger-fg)]"
                  aria-label={t('mrMetadata.removeLabel', { name: label.name })}
                  disabled={busy}
                  onClick={() => onRemove(label)}
                >
                  <Xmark className="size-3" aria-hidden />
                </button>
              )}
              {alongside?.(label)}
            </li>
          ))}
          {onApplySuggestion &&
            suggestions.map((label) => (
              <li key={label.name} className="flex min-w-0 max-w-full">
                <button
                  type="button"
                  className="mr-label-suggestion min-w-0 cursor-pointer rounded-full text-left opacity-60 hover:opacity-100 focus-visible:opacity-100 disabled:cursor-not-allowed"
                  aria-label={t('mrMetadata.addLabel', { name: label.name })}
                  disabled={busy}
                  onClick={() => onApplySuggestion(label)}
                >
                  <LabelChip label={label} />
                </button>
              </li>
            ))}
          {!labels.length && !suggestions.length && (
            <li className="text-fg-muted text-xs">
              {t('mrMetadata.noLabels')}
            </li>
          )}
        </ul>
      ) : (
        <p className="text-fg-muted text-xs">{t('mrMetadata.noLabels')}</p>
      )}
      {children}
    </section>
  ),
);
