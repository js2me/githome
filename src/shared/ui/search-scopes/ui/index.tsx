import { t } from '@/shared/lib/i18n';

type SearchScopesProps<T extends string> = {
  scopes: readonly T[];
  value: T;
  labelFor: (scope: T) => string;
  onChange: (scope: T) => void;
  resultsId: string;
  focusInput: () => void;
};

export const SearchScopes = <T extends string>({
  scopes,
  value,
  labelFor,
  onChange,
  resultsId,
  focusInput,
}: SearchScopesProps<T>) => (
  <div
    className="palette-scopes"
    role="radiogroup"
    aria-label={t('palette.scopes')}
    aria-controls={resultsId}
    onKeyDown={(event) => {
      if (
        event.nativeEvent.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
      )
        return;
      const direction = event.key === 'ArrowRight' ? 1 : -1;
      const index =
        (scopes.indexOf(value) + direction + scopes.length) % scopes.length;
      const next = scopes[index];
      if (!next) return;
      event.preventDefault();
      onChange(next);
      event.currentTarget.querySelectorAll('button')[index]?.focus();
    }}
  >
    {scopes.map((scope) => (
      <button
        key={scope}
        type="button"
        role="radio"
        aria-checked={value === scope}
        tabIndex={value === scope ? 0 : -1}
        onClick={() => {
          onChange(scope);
          focusInput();
        }}
      >
        {labelFor(scope)}
      </button>
    ))}
  </div>
);
