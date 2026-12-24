import { createUniqueId } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ArrowRotateLeft } from '@/shared/lib/solid/icons';
export function MrMergeMessage(_props: {
  label: string;
  value: string;
  defaultValue: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  let field!: HTMLTextAreaElement;
  const id = createUniqueId();
  const labelId = `${id}-label`;
  return (
    <div class="mr-merge-message">
      <div class="mr-merge-message__header">
        <label id={labelId} for={id}>
          {_props.label}
        </label>
        {_props.value !== _props.defaultValue && (
          <button
            type="button"
            class="mr-merge-message__reset"
            aria-describedby={labelId}
            disabled={_props.disabled}
            onClick={() => {
              _props.onChange(_props.defaultValue);
              field.focus();
            }}
          >
            <ArrowRotateLeft className="size-3.5 shrink-0" aria-hidden="true" />
            {t('review.mergeRestoreMessage')}
          </button>
        )}
      </div>
      <textarea
        ref={field}
        id={id}
        rows={4}
        class="glass-input mr-merge-message__input"
        value={_props.value}
        disabled={_props.disabled}
        placeholder={t('review.mergeDefaultMessage')}
        onInput={(event) => _props.onChange(event.target.value)}
      />
    </div>
  );
}
