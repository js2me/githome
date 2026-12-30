import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import {
  branchOptions,
  branchPermissions,
  branchRoles,
  editableDefaults,
} from '@/shared/api/gitlab/endpoints/projects/edits/group';
import { t } from '@/shared/lib/i18n';
import { roleLabel } from '../../../../model/features/group';
import { ResourceVM } from '../../../../model/vm';

export function GroupBranchDefaults() {
  const model = useViewModel(ResourceVM);
  const initial = model.resource!;
  const policy = editableDefaults(initial);
  return (
    <div
      class="resource-stack"
      data-settings-section="branchDefaults"
      hidden={model.section !== 'branchDefaults'}
    >
      <p class="gh-hint">{t('groupPolicy.defaultsHint')}</p>
      {'default_branch' in initial && (
        <label class="gh-field">
          {t('groupPolicy.defaultName')}
          <input
            class="gh-input"
            name="default_branch"
            placeholder={t('management.serverDefault')}
            value={initial.default_branch ?? ''}
          />
        </label>
      )}
      {policy ? (
        <>
          <div class="resource-pair">
            <For each={branchPermissions}>
              {(key) => (
                <label class="gh-field">
                  {t(
                    key === 'allowed_to_push'
                      ? 'protection.push'
                      : 'protection.merge',
                  )}
                  <select
                    class="gh-input"
                    name={key}
                    value={String(policy[key][0].access_level)}
                  >
                    <For each={branchRoles}>
                      {(role) => (
                        <option value={String(role)}>{roleLabel(role)}</option>
                      )}
                    </For>
                  </select>
                </label>
              )}
            </For>
          </div>
          <p class="gh-hint">{t('protection.pushHint')}</p>
          <For each={branchOptions}>
            {(key) =>
              typeof policy[key] === 'boolean' && (
                <label class="resource-check">
                  <input type="hidden" name={`visible_${key}`} value="1" />
                  <input type="checkbox" name={key} checked={policy[key]} />
                  {t(`groupPolicy.${key}`)}
                </label>
              )
            }
          </For>
        </>
      ) : (
        initial.default_branch_protection_defaults && (
          <p class="gh-hint">{t('groupPolicy.unknown')}</p>
        )
      )}
    </div>
  );
}
