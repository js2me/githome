import { useViewModel } from 'mobx-view-model-solid';
import { createSignal } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { suggestedPath } from '../../../model/fields';
import { ResourceVM } from '../../../model/vm';

export function NamePath(props: { existing?: boolean }) {
  const model = useViewModel(ResourceVM);
  const initial = props.existing ? model.resource : undefined;
  const [path, setPath] = createSignal(initial?.path ?? '');
  let custom = !!initial;
  const reveal = () => {
    if (model.action === 'edit') model.select('edit');
  };
  return (
    <div class="resource-pair">
      <label class="gh-field">
        {t('group.name')}
        <input
          required
          name="name"
          class="gh-input"
          value={initial?.name ?? ''}
          onInvalid={reveal}
          onInput={(event) => {
            if (!custom) setPath(suggestedPath(event.currentTarget.value));
          }}
        />
      </label>
      <label class="gh-field">
        {t('group.path')}
        <input
          required
          name="path"
          readOnly={model.action === 'edit' && model.access.rename === false}
          class="gh-input"
          autocomplete="off"
          spellcheck={false}
          autocapitalize="off"
          pattern="[^\/]+"
          value={path()}
          onInvalid={reveal}
          onInput={(event) => {
            custom = !!initial || !!event.currentTarget.value;
            setPath(event.currentTarget.value);
          }}
        />
      </label>
    </div>
  );
}
