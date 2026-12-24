import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ReferenceLensVM } from '../../model/reference-lens';
export const ReferenceCodeLens = withPropsViewModel(
  ReferenceLensVM,
  ({ model }) => {
    return (
      <span
        class="reference-code-lens"
        ref={(element) => bindElement(element, () => model.marker)}
      >
        {model.lenses === 'loading' && (
          <span class="reference-code-lens-button" title={t('common.loading')}>
            …
          </span>
        )}
        {model.lenses === 'error' && (
          <button
            type="button"
            class="reference-code-lens-button"
            title={t('navigation.referencesError')}
            onClick={(event) => {
              event.stopPropagation();
              if (model.path)
                void model.payload.navigation.loadLenses(
                  model.path,
                  model.payload.old,
                );
            }}
          >
            {t('navigation.referencesRetry')}
          </button>
        )}
        {Array.isArray(model.lenses) &&
          model.lenses.map((lens) => {
            const name = lens.definition.name;
            const references = t('navigation.referenceCount', {
              count: lens.count,
              plus: lens.complete ? '' : '+',
            });
            return (
              <button
                data-reference-lens=""
                data-reference-symbol={name}
                aria-label={t('navigation.referenceLensTitle', {
                  name,
                  references,
                })}
                type="button"
                class="reference-code-lens-button"
                title={
                  lens.complete ? undefined : t('navigation.referencesPartial')
                }
                onClick={(event) =>
                  model.payload.navigation.openLens(
                    event,
                    lens,
                    model.payload.old,
                  )
                }
              >
                {references}
              </button>
            );
          })}
      </span>
    );
  },
);
