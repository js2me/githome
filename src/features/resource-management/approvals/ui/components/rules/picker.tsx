import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Check, Plus, Xmark } from '@/shared/lib/solid/icons';
import { ApprovalSettingsVM } from '../../../model/vm';

export function Approvers() {
  const model = useViewModel(ApprovalSettingsVM);
  const draft = model.draft!;
  const placeholder = () =>
    t(
      draft.kind === 'user'
        ? model.group
          ? 'approvalDefaults.findUser'
          : 'approvalRules.findUser'
        : model.group
          ? 'approvalDefaults.findGroup'
          : 'approvalRules.findGroup',
    );
  return (
    <fieldset class="grid min-w-0 gap-2.5">
      <legend class="mb-2 font-medium text-[13px]">
        {t('approvalRules.approvers')}
      </legend>
      <Show when={draft.allowAny || draft.any}>
        <label class="resource-check">
          <input
            type="checkbox"
            name="any_approver"
            disabled={!draft.allowAny}
            checked={draft.any}
            onChange={(event) => draft.chooseAny(event.currentTarget.checked)}
          />
          {t('approvalRules.any')}
        </label>
      </Show>
      <Show when={!draft.any}>
        <div class="flex min-w-0 flex-wrap gap-1.5">
          <For each={['user', 'group'] as const}>
            {(kind) => (
              <button
                type="button"
                data-kind={kind}
                aria-pressed={draft.kind === kind}
                class="gh-btn gh-btn-sm"
                classList={{ 'gh-btn-quiet': draft.kind !== kind }}
                onClick={() => draft.find(kind, draft.search)}
              >
                {t(
                  kind === 'user'
                    ? 'approvalRules.members'
                    : 'approvalRules.groups',
                )}
              </button>
            )}
          </For>
        </div>
        {!!draft.members.length && (
          <ul class="flex min-w-0 flex-wrap gap-1">
            <For each={draft.members}>
              {(item) => (
                <li class="min-w-0">
                  <button
                    class="gh-btn gh-btn-sm max-w-full"
                    type="button"
                    aria-label={t('approvalRules.removeMember', {
                      name: item.path,
                    })}
                    data-approver={`${item.kind}-${item.id}`}
                    onClick={() => draft.toggle(item)}
                  >
                    <span class="min-w-0">
                      {item.kind === 'user' ? '@' : ''}
                      {item.path}
                    </span>
                    <Xmark aria-hidden="true" className="shrink-0" />
                  </button>
                </li>
              )}
            </For>
          </ul>
        )}
        <input
          class="gh-input"
          type="search"
          name="approver"
          autocomplete="off"
          aria-label={placeholder()}
          placeholder={placeholder()}
          value={draft.search}
          onInput={(event) => draft.find(draft.kind, event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.preventDefault();
          }}
        />
        <Show when={draft.search.trim()}>
          <Show
            when={!draft.pending && !draft.failed && draft.found.length}
            fallback={
              <p class="gh-hint" role="status">
                {t(
                  draft.pending
                    ? 'common.loading'
                    : draft.failed
                      ? 'approvalRules.searchFailed'
                      : 'management.noResults',
                )}
              </p>
            }
          >
            <ul class="max-h-36 overflow-y-auto rounded-md border border-border-subtle">
              <For each={draft.found}>
                {(item) => (
                  <li>
                    <button
                      type="button"
                      class="flex min-h-9 w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-1 text-start text-[13px] hover:bg-canvas-muted"
                      data-approval-candidate={item.id}
                      aria-pressed={draft.has(item)}
                      onClick={() => draft.toggle(item)}
                    >
                      <span class="min-w-0">
                        {item.name} <span class="gh-hint">@{item.path}</span>
                      </span>
                      {draft.has(item) ? (
                        <Check className="shrink-0 text-[var(--glass-accent)]" />
                      ) : (
                        <Plus className="shrink-0" />
                      )}
                    </button>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </Show>
        {draft.members.some((item) => item.kind === 'group') && (
          <p class="gh-hint">{t('approvalRules.direct')}</p>
        )}
      </Show>
    </fieldset>
  );
}
