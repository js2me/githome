import { ArrowRotateLeft } from '@gravity-ui/icons';
import { useId } from 'react';
import { t } from '@/shared/lib/i18n';

export function MrMergeMessage({
  label,
  value,
  defaultValue,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  defaultValue: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const labelId = `${id}-label`;
  return (
    <div className="mr-merge-message">
      <div className="mr-merge-message__header">
        <label id={labelId} htmlFor={id}>
          {label}
        </label>
        {value !== defaultValue && (
          <button
            type="button"
            className="mr-merge-message__reset"
            aria-describedby={labelId}
            disabled={disabled}
            onClick={(event) => {
              onChange(defaultValue);
              event.currentTarget.ownerDocument.getElementById(id)?.focus();
            }}
          >
            <ArrowRotateLeft className="size-3.5 shrink-0" aria-hidden />
            {t('review.mergeRestoreMessage')}
          </button>
        )}
      </div>
      <textarea
        id={id}
        rows={4}
        className="glass-input mr-merge-message__input"
        value={value}
        disabled={disabled}
        placeholder={t('review.mergeDefaultMessage')}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
