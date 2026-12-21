import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { ReferenceLensVM } from '../../model/reference-lens';

export const ReferenceCodeLens = withPropsViewModel(
  ReferenceLensVM,
  ({ model }) => {
    const { old, navigation } = model.payload;
    const state = model.lenses;
    return (
      <span className="reference-code-lens" ref={model.marker}>
        {state === 'loading' && (
          <span
            className="reference-code-lens-button"
            title={t('common.loading')}
          >
            …
          </span>
        )}
        {state === 'error' && (
          <button
            type="button"
            className="reference-code-lens-button"
            title={t('navigation.referencesError')}
            onClick={(event) => {
              event.stopPropagation();
              if (model.path) void navigation.loadLenses(model.path, old);
            }}
          >
            {t('navigation.referencesRetry')}
          </button>
        )}
        {Array.isArray(state) &&
          state.map((lens) => {
            const name = lens.definition.name;
            const references = t('navigation.referenceCount', {
              count: lens.count,
              plus: lens.complete ? '' : '+',
            });
            return (
              <button
                key={`${name}:${lens.definition.range.start.column}`}
                data-reference-lens=""
                data-reference-symbol={name}
                aria-label={t('navigation.referenceLensTitle', {
                  name,
                  references,
                })}
                type="button"
                className="reference-code-lens-button"
                title={
                  lens.complete ? undefined : t('navigation.referencesPartial')
                }
                onClick={(event) => navigation.openLens(event, lens, old)}
              >
                {references}
              </button>
            );
          })}
      </span>
    );
  },
);
