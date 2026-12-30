import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import {
  accessFields,
  accessLabels,
  overlaps,
} from '@/shared/lib/gitlab/protection/rules';
import { t } from '@/shared/lib/i18n';
import {
  CircleInfo,
  CodeFork,
  LockOpen,
  Pencil,
} from '@/shared/lib/solid/icons';
import { SettingsVM } from '../../model/vm';
import { AccessSummary } from './access-summary';

export const RuleList = () => {
  const model = useViewModel(SettingsVM);
  const columns = () =>
    model.showUnprotect
      ? 'md:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))_5rem] gap-3 px-4'
      : 'md:grid-cols-[minmax(0,1.2fr)_repeat(2,minmax(0,1fr))_5rem] gap-3 px-4';
  const fields = () =>
    accessFields.filter(
      (field) => field !== 'unprotect_access_levels' || model.showUnprotect,
    );

  return (
    <>
      {!model.visibleRules.length ? (
        <p class="py-10 text-center text-fg-muted">
          {t(model.rules.length ? 'mrMetadata.noMatches' : 'protection.empty')}
        </p>
      ) : (
        <>
          <div
            class={`hidden md:grid ${columns()} wrap-anywhere py-3 font-semibold text-fg-muted text-xs`}
          >
            <span>{t('files.branch')}</span>
            <For each={fields()}>
              {(field) => <span>{t(accessLabels[field])}</span>}
            </For>
          </div>
          {model.visibleRules.map((rule) => (
            <article
              class={`grid grid-cols-[minmax(0,1fr)_auto] items-center border-[var(--glass-border)] border-t py-3 first-of-type:max-md:border-t-0 ${columns()}`}
            >
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <CodeFork
                    className="shrink-0 text-fg-muted"
                    aria-hidden="true"
                  />
                  <code class="break-all font-medium">{rule.name}</code>
                </div>
                {rule.inherited && (
                  <p class="ms-6 mt-1 text-fg-muted text-xs">
                    {t('protection.inherited')}
                  </p>
                )}
                {!rule.name.includes('*') &&
                  overlaps(rule.name, model.rules) && (
                    <p class="ms-6 mt-1 text-fg-muted text-xs">
                      {t('protection.matched')}
                    </p>
                  )}
              </div>
              <For each={fields()}>
                {(field) => (
                  <div class="col-span-2 grid min-w-0 grid-cols-[40%_minmax(0,1fr)] items-center gap-2 max-[360px]:grid-cols-[minmax(0,1fr)] max-[360px]:gap-1 md:col-span-1 md:block">
                    <span class="wrap-anywhere text-fg-muted text-xs md:hidden">
                      {t(accessLabels[field])}
                    </span>
                    <div class="min-w-0">
                      {rule[field] ? (
                        <AccessSummary
                          levels={rule[field]}
                          unprotect={field === 'unprotect_access_levels'}
                        />
                      ) : (
                        <span class="gh-hint">—</span>
                      )}
                      {field === 'merge_access_levels' &&
                        typeof rule.code_owner_approval_required ===
                          'boolean' && (
                          <p
                            class="wrap-anywhere mt-1 text-fg-muted text-xs"
                            data-code-owners={rule.code_owner_approval_required}
                          >
                            {t(
                              rule.code_owner_approval_required
                                ? 'protection.ownersOn'
                                : 'protection.ownersOff',
                            )}
                          </p>
                        )}
                      {field === 'push_access_levels' &&
                        rule.allow_force_push && (
                          <p class="wrap-anywhere mt-1 text-xs">
                            {t('protection.forceOn')}
                          </p>
                        )}
                    </div>
                  </div>
                )}
              </For>
              {model.canEdit && !rule.inherited && (
                <div class="col-start-2 row-start-1 flex justify-end gap-1 md:col-start-[-2]">
                  <button
                    type="button"
                    class="glass-control grid size-9 place-items-center rounded-lg [@media(pointer:coarse)]:size-10"
                    title={t('team.edit')}
                    aria-label={t('team.edit')}
                    disabled={model.busy}
                    onClick={() => void model.edit(rule)}
                  >
                    <Pencil aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    class="grid size-9 place-items-center rounded-lg text-fg-muted hover:bg-[var(--glass-hover)] hover:text-[var(--color-danger-fg)] [@media(pointer:coarse)]:size-10"
                    title={t('protection.delete')}
                    aria-label={t('protection.delete')}
                    disabled={model.busy}
                    onClick={() => void model.remove(rule)}
                  >
                    <LockOpen aria-hidden="true" />
                  </button>
                </div>
              )}
            </article>
          ))}
          {model.rules.some((r) => r.name.includes('*')) && (
            <p class="flex items-start gap-2 border-[var(--glass-border)] border-t px-4 py-3 text-fg-muted text-xs">
              <CircleInfo aria-hidden="true" className="shrink-0" />
              {t('protection.overlap')}
            </p>
          )}
        </>
      )}
    </>
  );
};
