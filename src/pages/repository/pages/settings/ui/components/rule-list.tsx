import { t } from '@/shared/lib/i18n';
import {
  CircleInfo,
  CodeFork,
  LockOpen,
  Pencil,
} from '@/shared/lib/solid/icons';
import { overlaps } from '../../model/rules';
import type { SettingsVM } from '../../model/vm';
import { AccessSummary } from './access-summary';

const columns =
  'md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,1fr)_5rem] gap-3 px-4';
export const RuleList = ({ model }: { model: SettingsVM }) => {
  return (
    <>
      {(() => {
        if (!model.visibleRules.length)
          return (
            <p class="py-10 text-center text-fg-muted">
              {t(
                model.rules.length
                  ? 'mrMetadata.noMatches'
                  : 'protection.empty',
              )}
            </p>
          );
        return (
          <>
            <div
              class={`hidden md:grid ${columns} py-3 font-bold text-fg-muted text-sm`}
            >
              <span>{t('files.branch')}</span>
              <span>{t('protection.merge')}</span>
              <span>{t('protection.push')}</span>
            </div>
            {model.visibleRules.map((rule) => (
              <article
                class={`grid grid-cols-[minmax(0,1fr)_auto] items-center border-[var(--glass-border)] border-t py-3 first-of-type:max-md:border-t-0 ${columns}`}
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
                {(['merge_access_levels', 'push_access_levels'] as const).map(
                  (field) => (
                    <div class="col-span-2 grid min-w-0 grid-cols-[40%_minmax(0,1fr)] items-center gap-2 md:col-span-1 md:block">
                      <span class="text-fg-muted text-xs md:hidden">
                        {t(
                          field === 'merge_access_levels'
                            ? 'protection.merge'
                            : 'protection.push',
                        )}
                      </span>
                      <div class="min-w-0">
                        <AccessSummary model={model} levels={rule[field]} />
                        {field === 'push_access_levels' &&
                          rule.allow_force_push && (
                            <p class="mt-1 text-xs">Force push ✓</p>
                          )}
                      </div>
                    </div>
                  ),
                )}
                {model.canEdit && !rule.inherited && (
                  <div class="col-start-2 row-start-1 flex justify-end gap-1 md:col-start-4">
                    <button
                      type="button"
                      class="glass-control grid size-9 place-items-center rounded-lg"
                      title={t('team.edit')}
                      aria-label={t('team.edit')}
                      disabled={model.busy}
                      onClick={() => void model.edit(rule)}
                    >
                      <Pencil aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      class="grid size-9 place-items-center rounded-lg text-fg-muted hover:bg-[var(--glass-hover)] hover:text-[var(--color-danger-fg)]"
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
        );
      })()}
    </>
  );
};
