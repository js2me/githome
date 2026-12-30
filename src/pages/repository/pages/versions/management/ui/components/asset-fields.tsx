import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import {
  type AssetType,
  assetTypes,
} from '@/shared/api/gitlab/endpoints/versions/contracts';
import { t } from '@/shared/lib/i18n';
import { VersionDialogVM } from '../../model/vm';

export function AssetFields() {
  const model = useViewModel(VersionDialogVM);
  return (
    <fieldset
      class="grid min-w-0 gap-3"
      disabled={model.pending || model.blocked}
    >
      <label class="gh-field">
        {t('versionActions.assetName')}
        <input
          class="gh-input"
          name="name"
          required
          value={model.name}
          onInput={(event) => model.setValue('name', event.currentTarget.value)}
        />
      </label>
      <label class="gh-field">
        URL
        <input
          class="gh-input"
          name="url"
          type="url"
          required
          placeholder="https://"
          value={model.url}
          onInput={(event) => model.setValue('url', event.currentTarget.value)}
        />
      </label>
      <label class="gh-field">
        {t('versionActions.type')}
        <select
          class="gh-input"
          name="link_type"
          value={model.linkType}
          onChange={(event) =>
            model.setType(event.currentTarget.value as AssetType)
          }
        >
          <For each={assetTypes}>
            {(kind) => (
              <option value={kind}>{t(`versionActions.${kind}`)}</option>
            )}
          </For>
        </select>
      </label>
      <label class="gh-field">
        {t('versionActions.assetPath')}
        <input
          class="gh-input"
          name="direct_asset_path"
          placeholder={
            (model.asset && model.download(model.asset)?.path) || '/bin/app.zip'
          }
          value={model.path}
          onInput={(event) => model.setValue('path', event.currentTarget.value)}
        />
      </label>
      {model.asset && <p class="gh-hint">{t('versionActions.keepPath')}</p>}
    </fieldset>
  );
}
