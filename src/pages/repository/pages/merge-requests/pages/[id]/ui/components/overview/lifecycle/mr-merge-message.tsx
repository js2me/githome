import { createUniqueId } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ArrowRotateLeft } from '@/shared/lib/solid/icons';
export function MrMergeMessage(props: {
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
          {props.label}
        </label>
        {props.value !== props.defaultValue && (
          <button
            type="button"
            class="mr-merge-message__reset"
            aria-describedby={labelId}
            disabled={props.disabled}
            onClick={() => {
              props.onChange(props.defaultValue);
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
        value={props.value}
        disabled={props.disabled}
        placeholder={t('review.mergeDefaultMessage')}
        onInput={(event) => props.onChange(event.target.value)}
      />
    </div>
  );
}
