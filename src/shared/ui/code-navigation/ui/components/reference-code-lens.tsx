import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { ReferenceLensVM } from '../../model/reference-lens';

export const ReferenceCodeLens = withPropsViewModel(
  ReferenceLensVM,
  ({ model }) => {
    const { old, navigation } = model.payload;
    return (
      <span className="reference-code-lens" ref={model.marker}>
        {model.lenses?.map((lens) => {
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
