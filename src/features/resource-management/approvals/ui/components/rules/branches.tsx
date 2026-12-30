import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import type { BranchMode } from '@/shared/api/gitlab/endpoints/projects/approvals/rules';
import { t } from '@/shared/lib/i18n';
import { ApprovalSettingsVM } from '../../../model/vm';

export function Branches() {
  const model = useViewModel(ApprovalSettingsVM);
  const draft = model.draft!;
  return (
    <div class="grid min-w-0 gap-2.5">
      <Show
        when={!model.group}
        fallback={<p class="gh-hint">{t('approvalDefaults.protected')}</p>}
      >
        <label class="gh-field">
          {t('approvalDefaults.scope')}
          <select
            class="gh-input"
            name="approval-scope"
            value={draft.mode}
            onChange={(event) =>
              draft.chooseMode(event.currentTarget.value as BranchMode)
            }
          >
            <option value="all">{t('management.allBranches')}</option>
            <option value="protected">{t('approvalDefaults.protected')}</option>
            <option value="selected">{t('approvalDefaults.selected')}</option>
          </select>
        </label>
        <Show when={draft.mode === 'selected'}>
          {draft.optionsPending && (
            <p class="gh-hint" role="status">
              {t('common.loading')}
            </p>
          )}
          {draft.optionsFailed && (
            <button type="button" class="gh-btn" onClick={draft.loadChoices}>
              {t('common.retry')}
            </button>
          )}
          <Show when={draft.options}>
            <input
              class="gh-input"
              type="search"
              autocomplete="off"
              name="approval-branch"
              aria-label={t('approvalDefaults.searchBranches')}
              placeholder={t('approvalDefaults.searchBranches')}
              value={draft.filter}
              onInput={(event) =>
                draft.set('filter', event.currentTarget.value)
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.preventDefault();
              }}
            />
            <div class="grid max-h-40 min-w-0 gap-2 overflow-y-auto rounded-md border border-border-subtle p-2.5">
              <For
                each={draft.visible}
                fallback={<p class="gh-hint">{t('management.noResults')}</p>}
              >
                {(item) => (
                  <label class="resource-check">
                    <input
                      type="checkbox"
                      name="protected_branch_ids"
                      value={item.id}
                      checked={draft.branches.some(
                        (branch) => branch.id === item.id,
                      )}
                      onChange={() => draft.toggleBranch(item)}
                    />
                    <span class="min-w-0">
                      <code>{item.name}</code>
                      {item.inherited && (
                        <span class="gh-hint ms-2">
                          {t('protection.inherited')}
                        </span>
                      )}
                    </span>
                  </label>
                )}
              </For>
            </div>
          </Show>
        </Show>
      </Show>
    </div>
  );
}
