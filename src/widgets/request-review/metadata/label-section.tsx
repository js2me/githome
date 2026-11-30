import { Pencil } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { t } from '@/shared/lib/i18n';
import { LabelChip, type RequestLabel } from './label-chip';

export const RequestLabels = observer(
  ({
    labels,
    onEdit,
    dialog,
    expanded,
    busy,
    alongside,
    children,
  }: {
    labels: readonly RequestLabel[];
    onEdit?: () => void;
    dialog?: boolean;
    expanded?: boolean;
    busy?: boolean;
    alongside?: (label: RequestLabel) => ReactNode;
    children?: ReactNode;
  }) => (
    <section className="min-w-0 space-y-1.5">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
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
      {labels.length ? (
        <ul className="flex flex-wrap gap-1.5">
          {labels.map((label) => (
            <li
              key={label.name}
              className="flex min-w-0 max-w-full items-center gap-1"
            >
              <LabelChip label={label} />
              {alongside?.(label)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-fg-muted text-xs">{t('mrMetadata.noLabels')}</p>
      )}
      {children}
    </section>
  ),
);
