import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { VersionDialogVM } from '../../model/vm';

export function ReleaseFields() {
  const model = useViewModel(VersionDialogVM);
  return (
    <fieldset
      class="grid min-w-0 gap-3"
      disabled={model.pending || model.blocked}
    >
      <label class="gh-field">
        {t('versions.releaseName')}
        <input
          class="gh-input"
          name="name"
          required
          value={model.name}
          onInput={(event) => model.setValue('name', event.currentTarget.value)}
        />
      </label>
      <label class="gh-field">
        {t('versions.description')}
        <textarea
          class="gh-input"
          rows={6}
          name="description"
          value={model.notes}
          onInput={(event) =>
            model.setValue('notes', event.currentTarget.value)
          }
        />
      </label>
      <label class="gh-field">
        {t('versionActions.date')}
        <input
          class="gh-input"
          type="datetime-local"
          name="released_at"
          step="1"
          required={model.pane === 'edit'}
          value={model.date}
          onInput={(event) => model.setValue('date', event.currentTarget.value)}
        />
      </label>
      {model.pane === 'create' && (
        <p class="gh-hint">{t('versionActions.now')}</p>
      )}
    </fieldset>
  );
}
