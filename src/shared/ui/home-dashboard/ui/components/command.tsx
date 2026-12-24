import { createUniqueId, mergeProps } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ArrowRight, Magnifier } from '@/shared/lib/solid/icons';
export const HomeCommand = (_props: {
  label: string;
  value: string;
  busy?: boolean;
  error?: string;
  compact?: boolean;
  canSubmit: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) => {
  const _values = mergeProps(
    {
      compact: false,
    },
    _props,
  );
  const errorId = createUniqueId();
  const submitLabel = derived(() =>
    _values.busy ? t('navigation.opening') : t('navigation.open'),
  );
  return (
    <form
      class="home-command"
      data-compact={_values.compact ? '' : undefined}
      onSubmit={(event) => {
        event.preventDefault();
        _values.onSubmit();
      }}
    >
      <label class="glass-input home-command-field">
        <Magnifier
          className="size-4 shrink-0 text-fg-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label={_values.label}
          aria-describedby={_values.error ? errorId : undefined}
          aria-invalid={Boolean(_values.error)}
          placeholder={_values.label}
          enterkeyhint={_values.compact ? 'go' : undefined}
          value={_values.value}
          readOnly={_values.busy}
          spellcheck={false}
          onInput={(event) => _values.onChange(event.target.value)}
        />
      </label>
      {(!_values.compact || _values.canSubmit || _values.busy) && (
        <button
          class={
            _values.compact
              ? 'home-command-go'
              : 'glass-control rounded-md px-3 text-sm'
          }
          type="submit"
          disabled={!_values.canSubmit}
          aria-label={_values.compact ? submitLabel.value : undefined}
          title={_values.compact ? submitLabel.value : undefined}
        >
          {_values.compact ? (
            _values.busy ? (
              <span
                class="size-3.5 rounded-full border border-current border-t-transparent motion-safe:animate-spin"
                aria-hidden="true"
              />
            ) : (
              <ArrowRight className="size-4" aria-hidden="true" />
            )
          ) : (
            submitLabel.value
          )}
        </button>
      )}
      {_values.error && (
        <p
          id={errorId}
          role="alert"
          class="col-span-full text-[var(--color-danger-fg)] text-sm"
        >
          {_values.error}
        </p>
      )}
    </form>
  );
};
