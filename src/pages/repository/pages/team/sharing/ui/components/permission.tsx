import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { roleName } from '../../../model/team';
import { SharingDialogVM } from '../../model/vm';

export function Permission() {
  const model = useViewModel(SharingDialogVM);
  return (
    <fieldset
      class="grid min-w-0 gap-3"
      disabled={model.pending || model.blocked}
    >
      <label class="gh-field">
        {t('teamLinks.maximum')}
        <select
          name="group_access"
          class="gh-input"
          value={model.role || ''}
          required
          onChange={(event) => model.setRole(Number(event.currentTarget.value))}
        >
          <option value="" disabled>
            {t('team.chooseRole')}
          </option>
          <For each={model.roles}>
            {(level) => (
              <option value={level}>
                {roleName(level)}
                {level === 5 && ' · Premium / Ultimate'}
              </option>
            )}
          </For>
        </select>
      </label>
      <p class="gh-hint">
        {t(
          model.operation.type === 'grant' &&
            'groupId' in model.operation.sharing.scope
            ? 'teamLinks.groupLimit'
            : 'teamLinks.projectLimit',
        )}
      </p>
      {model.role === 50 && (
        <p role="status" class="gh-error">
          {t('team.ownerAccess')}
        </p>
      )}
      <label class="gh-field">
        {t('team.expiration')}
        <input
          name="expires_at"
          type="date"
          value={model.expires}
          class="gh-input"
          aria-invalid={model.invalidDate}
          onInput={(event) => model.setExpiration(event.currentTarget.value)}
        />
      </label>
      {model.invalidDate && (
        <p role="alert" class="gh-error">
          {t('teamLinks.expiration')}
        </p>
      )}
    </fieldset>
  );
}
