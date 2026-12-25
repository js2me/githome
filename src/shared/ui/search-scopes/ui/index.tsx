import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';

type SearchScopesProps<T extends string> = {
  scopes: readonly T[];
  value: T;
  labelFor: (scope: T) => string;
  onChange: (scope: T) => void;
  resultsId: string;
  focusInput: () => void;
};
export const SearchScopes = <T extends string>(props: SearchScopesProps<T>) => {
  return (
    <div
      class="palette-scopes"
      role="radiogroup"
      aria-label={t('palette.scopes')}
      aria-controls={props.resultsId}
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
          (props.scopes.indexOf(props.value) +
            direction +
            props.scopes.length) %
          props.scopes.length;
        const next = props.scopes[index];
        if (!next) return;
        event.preventDefault();
        props.onChange(next);
        event.currentTarget.querySelectorAll('button')[index]?.focus();
      }}
    >
      <For each={props.scopes}>
        {(scope) => (
          <button
            type="button"
            role="radio"
            aria-checked={props.value === scope}
            tabIndex={props.value === scope ? 0 : -1}
            onClick={() => {
              props.onChange(scope);
              props.focusInput();
            }}
          >
            {props.labelFor(scope)}
          </button>
        )}
      </For>
    </div>
  );
};
