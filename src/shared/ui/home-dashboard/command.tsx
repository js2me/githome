import { Magnifier } from '@gravity-ui/icons';
import { useId } from 'react';
import { t } from '@/shared/lib/i18n';

export const HomeCommand = ({
  label, value, busy, error, canSubmit, onChange, onSubmit,
}: {
  label: string;
  value: string;
  busy?: boolean;
  error?: string;
  canSubmit: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) => {
  const errorId = useId();
    return (
      <form
        className="home-command"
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
            value={value}
            readOnly={busy}
            spellCheck={false}
            onChange={(event) => onChange(event.target.value)}
          />
        </label>
        <button
          className="glass-control rounded-md px-3 text-sm"
          type="submit"
          disabled={!canSubmit}
        >
          {busy ? t('navigation.opening') : t('navigation.open')}
        </button>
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
