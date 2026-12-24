import { createMemo, createUniqueId, mergeProps } from 'solid-js';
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
  const values = mergeProps(
    {
      compact: false,
    },
    props,
  );
  const errorId = createUniqueId();
  const submitLabel = createMemo(() =>
    values.busy ? t('navigation.opening') : t('navigation.open'),
  );
  return (
    <form
      class="home-command"
      data-compact={values.compact ? '' : undefined}
      onSubmit={(event) => {
        event.preventDefault();
        values.onSubmit();
      }}
    >
      <label class="glass-input home-command-field">
        <Magnifier
          className="size-4 shrink-0 text-fg-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label={values.label}
          aria-describedby={values.error ? errorId : undefined}
          aria-invalid={Boolean(values.error)}
          placeholder={values.label}
          enterkeyhint={values.compact ? 'go' : undefined}
          value={values.value}
          readOnly={values.busy}
          spellcheck={false}
          onInput={(event) => values.onChange(event.target.value)}
        />
      </label>
      {(!values.compact || values.canSubmit || values.busy) && (
        <button
          class={
            values.compact
              ? 'home-command-go'
              : 'glass-control rounded-md px-3 text-sm'
          }
          type="submit"
          disabled={!values.canSubmit}
          aria-label={values.compact ? submitLabel() : undefined}
          title={values.compact ? submitLabel() : undefined}
        >
          {values.compact ? (
            values.busy ? (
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
      {values.error && (
        <p
          id={errorId}
          role="alert"
          class="col-span-full text-[var(--color-danger-fg)] text-sm"
        >
          {values.error}
        </p>
      )}
    </form>
  );
};
