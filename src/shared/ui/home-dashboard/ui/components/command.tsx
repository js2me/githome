import { createMemo, createUniqueId } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ArrowRight, Magnifier } from '@/shared/lib/solid/icons';
export const HomeCommand = (props: {
  label: string;
  value: string;
  busy?: boolean;
  error?: string;
  compact?: boolean;
  canSubmit: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) => {
  const errorId = createUniqueId();
  const submitLabel = createMemo(() =>
    props.busy ? t('navigation.opening') : t('navigation.open'),
  );
  return (
    <form
      class="home-command"
      data-compact={props.compact ? '' : undefined}
      onSubmit={(event) => {
        event.preventDefault();
        props.onSubmit();
      }}
    >
      <label class="glass-input home-command-field">
        <Magnifier
          className="size-4 shrink-0 text-fg-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label={props.label}
          aria-describedby={props.error ? errorId : undefined}
          aria-invalid={Boolean(props.error)}
          placeholder={props.label}
          enterkeyhint={props.compact ? 'go' : undefined}
          value={props.value}
          readOnly={props.busy}
          spellcheck={false}
          onInput={(event) => props.onChange(event.target.value)}
        />
      </label>
      {(!props.compact || props.canSubmit || props.busy) && (
        <button
          class={
            props.compact
              ? 'home-command-go'
              : 'glass-control rounded-md px-3 text-sm'
          }
          type="submit"
          disabled={!props.canSubmit}
          aria-label={props.compact ? submitLabel() : undefined}
          title={props.compact ? submitLabel() : undefined}
        >
          {props.compact ? (
            props.busy ? (
              <span
                class="size-3.5 rounded-full border border-current border-t-transparent motion-safe:animate-spin"
                aria-hidden="true"
              />
            ) : (
              <ArrowRight className="size-4" aria-hidden="true" />
            )
          ) : (
            submitLabel()
          )}
        </button>
      )}
      {props.error && (
        <p
          id={errorId}
          role="alert"
          class="col-span-full text-[var(--color-danger-fg)] text-sm"
        >
          {props.error}
        </p>
      )}
    </form>
  );
};
