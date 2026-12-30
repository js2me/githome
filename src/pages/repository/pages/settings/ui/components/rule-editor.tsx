import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import {
  accessFields,
  accessLabels,
} from '@/shared/lib/gitlab/protection/rules';
import { t } from '@/shared/lib/i18n';
import { CircleInfo, CodeFork } from '@/shared/lib/solid/icons';
import { SettingsVM } from '../../model/vm';
import { AccessPicker } from './access-picker';
import { AccessSummary } from './access-summary';
import { BranchSelect } from './branch-select';
import { Impact } from './protection/impact';

const row =
  'grid min-w-0 items-center gap-2 sm:grid-cols-[30%_minmax(0,1fr)] sm:gap-5';
const switches = [
  ['code_owner_approval_required', 'protection.owners'],
  ['allow_force_push', 'protection.force'],
] as const;

export const RuleEditor = () => {
  const model = useViewModel(SettingsVM);

  return (
    <Show when={model.draft}>
      {(draft) => (
        <fieldset disabled={model.busy} class="min-w-0">
          <div class="grid gap-4 px-4 py-4 sm:px-6 [&_button]:scroll-mb-20 [&_input]:scroll-mb-20">
            <div class={row}>
              <span class="font-medium" id="protected-branch-label">
                {t('files.branch')}
              </span>
              {model.original ? (
                <code class="flex min-w-0 items-center gap-2 break-all">
                  <CodeFork aria-hidden="true" className="shrink-0" />
                  <bdi>{draft().name}</bdi>
                </code>
              ) : (
                <BranchSelect />
              )}
            </div>
            <Show when={model.preview}>
              {(preview) => <Impact review={preview()} />}
            </Show>
            <Show when={draft().name.includes('*') && !model.preview}>
              <Show
                when={model.branches.error}
                fallback={<p role="status">{t('common.loading')}</p>}
              >
                <div
                  class="gh-error flex flex-wrap items-center gap-2"
                  role="alert"
                >
                  {String(model.branches.error)}
                  <button
                    type="button"
                    class="gh-btn"
                    onClick={() => void model.branches.refetch()}
                  >
                    {t('common.retry')}
                  </button>
                </div>
              </Show>
            </Show>
            <For each={accessFields}>
              {(field) => (
                <Show when={draft()[field] !== undefined}>
                  <div class={row}>
                    <span class="font-medium" id={field}>
                      {t(accessLabels[field])}
                    </span>
                    <div class="grid min-w-0 gap-1.5">
                      {field !== 'unprotect_access_levels' ||
                      model.features.unprotect ? (
                        <AccessPicker field={field} />
                      ) : (
                        <AccessSummary
                          levels={draft()[field] ?? []}
                          unprotect
                        />
                      )}
                      {field === 'unprotect_access_levels' &&
                        (model.missingUnprotect ? (
                          <p class="gh-error" role="alert">
                            {t('protection.needsUnprotect')}
                          </p>
                        ) : (
                          <p class="gh-hint">{t('protection.unprotectHint')}</p>
                        ))}
                    </div>
                  </div>
                </Show>
              )}
            </For>
            <div class="grid gap-2 border-[var(--glass-border)] border-t pt-3">
              <For each={switches}>
                {([field, label]) => (
                  <Show when={typeof draft()[field] === 'boolean'}>
                    <label class="flex min-h-9 cursor-pointer items-center justify-between gap-3 sm:grid sm:grid-cols-[30%_1fr] sm:gap-5">
                      <span class="font-medium">{t(label)}</span>
                      <input
                        type="checkbox"
                        name={field}
                        role="switch"
                        disabled={
                          field === 'code_owner_approval_required' &&
                          !model.features.owners
                        }
                        class="h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-fg-muted p-0.5 transition-colors before:block before:size-4 before:rounded-full before:bg-white before:transition-transform checked:bg-[var(--glass-accent)] checked:before:translate-x-4 disabled:cursor-not-allowed disabled:opacity-50"
                        checked={draft()[field]}
                        onChange={(e) =>
                          model.change({ [field]: e.currentTarget.checked })
                        }
                      />
                    </label>
                  </Show>
                )}
              </For>
            </div>
            <p class="flex gap-2 text-fg-muted text-xs leading-5">
              <CircleInfo aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>
                {t('protection.pushHint')} {t('protection.tier')}
              </span>
            </p>
          </div>
          <div class="sticky bottom-[var(--workbench-footer-height)] z-10 flex flex-wrap justify-end gap-2 rounded-b-xl border-[var(--glass-border)] border-t bg-canvas-overlay px-4 py-3 sm:px-6">
            {model.error && (
              <p
                class="gh-error wrap-anywhere max-h-[20dvh] basis-full overflow-y-auto"
                role="alert"
              >
                {model.error}
              </p>
            )}
            <button type="button" class="gh-btn" onClick={model.cancel}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              class="gh-btn gh-btn-primary"
              disabled={!model.valid}
              onClick={model.save}
            >
              {t('common.save')}
            </button>
          </div>
        </fieldset>
      )}
    </Show>
  );
};
