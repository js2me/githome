import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { VersionDialogVM } from '../../model/vm';

export function ConfirmRemoval() {
  const model = useViewModel(VersionDialogVM);
  return (
    <>
      <p>
        {t(
          model.pane === 'removeAsset'
            ? 'versionActions.removeLinkHint'
            : model.pane === 'removeRelease'
              ? 'versionActions.removeReleaseHint'
              : 'versionActions.removeTagHint',
        )}
      </p>
      {model.pane === 'removeRelease' && (
        <p class="gh-hint">
          {model.release?.name} · {t('versionActions.assets')} ·{' '}
          {model.links.length}
        </p>
      )}
      <label class="gh-field">
        {t('versionActions.confirm', { name: model.expectedName })}
        <input
          class="gh-input"
          name="confirm"
          autocomplete="off"
          spellcheck={false}
          required
          disabled={model.pending || model.blocked}
          value={model.confirmation}
          onInput={(event) =>
            model.setValue('confirmation', event.currentTarget.value)
          }
        />
      </label>
    </>
  );
}
