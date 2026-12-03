import { ArrowRight, Magnifier } from '@gravity-ui/icons';
import { useId } from 'react';
import { t } from '@/shared/lib/i18n';

export const HomeCommand = ({
  label,
  value,
  busy,
  error,
  compact = false,
  canSubmit,
  onChange,
  onSubmit,
}: {
  label: string;
  value: string;
  busy?: boolean;
  error?: string;
  compact?: boolean;
  canSubmit: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) => {
  const errorId = useId();
  const submitLabel = busy ? t('navigation.opening') : t('navigation.open');
  return (
    <form
      className="home-command"
      data-compact={compact ? '' : undefined}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <label className="glass-input home-command-field">
        <Magnifier className="size-4 shrink-0 text-fg-muted" aria-hidden />
        <input
          type="search"
          aria-label={label}
          aria-describedby={error ? errorId : undefined}
          aria-invalid={Boolean(error)}
          placeholder={label}
          enterKeyHint={compact ? 'go' : undefined}
          value={value}
          readOnly={busy}
          spellCheck={false}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      {(!compact || canSubmit || busy) && (
        <button
          className={
            compact
              ? 'home-command-go'
              : 'glass-control rounded-md px-3 text-sm'
          }
          type="submit"
          disabled={!canSubmit}
          aria-label={compact ? submitLabel : undefined}
          title={compact ? submitLabel : undefined}
        >
          {compact ? (
            busy ? (
              <span
                className="size-3.5 rounded-full border border-current border-t-transparent motion-safe:animate-spin"
                aria-hidden
              />
            ) : (
              <ArrowRight className="size-4" aria-hidden />
            )
          ) : (
            submitLabel
          )}
        </button>
      )}
      {error && (
        <p
          id={errorId}
          role="alert"
          className="col-span-full text-[var(--color-danger-fg)] text-sm"
        >
          {error}
        </p>
      )}
    </form>
  );
};
