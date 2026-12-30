import { useViewModel } from 'mobx-view-model-solid';
import { onMount } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ResourceVM } from '../../../model/vm';
import { MirrorBranchFilter } from './branch-filter';
import { MirrorHostKeys } from './host-keys';

export function MirrorEditor() {
  const tools = useViewModel(ResourceVM).tools!;
  const mirror = tools.editing!;
  let header!: HTMLHeadingElement;
  onMount(() => {
    header.focus({ preventScroll: true });
    header.scrollIntoView({ block: 'nearest' });
  });
  return (
    <fieldset
      ref={tools.track}
      class="resource-stack"
      data-mirror-draft
      onInput={tools.edit}
      onChange={tools.edit}
    >
      <h4 class="break-all font-medium" ref={header} tabIndex={-1}>
        #{mirror.id} · {mirror.host}
      </h4>
      <MirrorBranchFilter
        protected={mirror.only_protected_branches}
        pattern={mirror.pattern}
      />
      <label class="resource-check">
        <input
          type="checkbox"
          name="divergent"
          checked={mirror.keep_divergent_refs}
        />
        {t('management.keep_divergent_refs')}
      </label>
      {mirror.sshTransport && (
        <>
          <label class="gh-field">
            {t('management.authentication')}
            <select
              name="authentication"
              class="gh-input"
              value={mirror.ssh ? 'ssh_public_key' : 'password'}
            >
              <option value="ssh_public_key">
                {t('management.publicKey')}
              </option>
              <option value="password">{t('management.passwordAuth')}</option>
            </select>
          </label>
          <MirrorHostKeys
            host={mirror.host}
            fingerprints={mirror.fingerprints}
          />
        </>
      )}
      <div class="flex flex-wrap gap-2">
        <button type="button" class="gh-btn" onClick={() => tools.openEditor()}>
          {t('common.cancel')}
        </button>
        <button
          type="button"
          class="gh-btn gh-btn-primary"
          disabled={!tools.ready || !tools.edited}
          onClick={(event) => {
            const form = event.currentTarget.form!;
            void tools.change(mirror, () => new FormData(form));
          }}
        >
          {t('common.save')}
        </button>
      </div>
    </fieldset>
  );
}
