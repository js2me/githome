import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { coverage } from '../../model/draft';
import { StatusServicesVM } from '../../model/vm';

export function Branches() {
  const model = useViewModel(StatusServicesVM);
  const draft = model.draft!;
  return (
    <div class="grid min-w-0 gap-2">
      <label class="gh-field">
        {t('approvalDefaults.scope')}
        <select
          class="gh-input"
          name="status-scope"
          value={draft.selected ? 'selected' : 'all'}
          onChange={(event) =>
            draft.set('selected', event.currentTarget.value === 'selected')
          }
        >
          <option value="all">{t('management.allBranches')}</option>
          <option value="selected" disabled={!draft.choices?.length}>
            {t('statusServices.selected')}
          </option>
        </select>
      </label>
      <Show when={!draft.choices}>
        <p class="gh-hint">{t('statusServices.missingBranches')}</p>
      </Show>
      <Show when={draft.selected}>
        <input
          class="gh-input"
          type="search"
          autocomplete="off"
          name="status-filter"
          aria-label={t('approvalDefaults.searchBranches')}
          placeholder={t('approvalDefaults.searchBranches')}
          value={draft.filter}
          onInput={(event) => draft.set('filter', event.currentTarget.value)}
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
                  checked={draft.targets.some(({ id }) => id === item.id)}
                  onChange={() => draft.toggle(item)}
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
        <p class="gh-hint" role="status">
          {draft.targets.length
            ? coverage(draft.targets)
            : t('approvalDefaults.chooseBranch')}
        </p>
      </Show>
    </div>
  );
}
