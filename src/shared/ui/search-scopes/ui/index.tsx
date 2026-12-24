import { t } from '@/shared/lib/i18n';

type SearchScopesProps<T extends string> = {
  scopes: readonly T[];
  value: T;
  labelFor: (scope: T) => string;
  onChange: (scope: T) => void;
  resultsId: string;
  focusInput: () => void;
};
export const SearchScopes = <T extends string>(
  _props: SearchScopesProps<T>,
) => {
  return (
    <div
      class="palette-scopes"
      role="radiogroup"
      aria-label={t('palette.scopes')}
      aria-controls={_props.resultsId}
      onKeyDown={(event) => {
        if (
          event.isComposing ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
        )
          return;
        const direction = event.key === 'ArrowRight' ? 1 : -1;
        const index =
          (_props.scopes.indexOf(_props.value) +
            direction +
            _props.scopes.length) %
          _props.scopes.length;
        const next = _props.scopes[index];
        if (!next) return;
        event.preventDefault();
        _props.onChange(next);
        event.currentTarget.querySelectorAll('button')[index]?.focus();
      }}
    >
      {_props.scopes.map((scope) => (
        <button
          type="button"
          role="radio"
          aria-checked={_props.value === scope}
          tabIndex={_props.value === scope ? 0 : -1}
          onClick={() => {
            _props.onChange(scope);
            _props.focusInput();
          }}
        >
          {_props.labelFor(scope)}
        </button>
      ))}
    </div>
  );
};
