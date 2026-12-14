import { CircleInfo, CodeFork, LockOpen, Pencil } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { overlaps } from '../../model/rules';
import type { SettingsVM } from '../../model/vm';
import { AccessSummary } from './access-summary';

const columns =
  'md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,1fr)_5rem] gap-3 px-4';
export const RuleList = observer(({ model }: { model: SettingsVM }) => {
  if (!model.visibleRules.length)
    return (
      <p className="py-10 text-center text-fg-muted">
        {t(model.rules.length ? 'mrMetadata.noMatches' : 'protection.empty')}
      </p>
    );
  return (
    <>
      <div
        className={`hidden md:grid ${columns} py-3 font-bold text-fg-muted text-sm`}
      >
        <span>{t('files.branch')}</span>
        <span>{t('protection.merge')}</span>
        <span>{t('protection.push')}</span>
      </div>
      {model.visibleRules.map((rule) => (
        <article
          key={rule.name}
          className={`grid grid-cols-[minmax(0,1fr)_auto] items-center border-[var(--glass-border)] border-t py-3 first-of-type:max-md:border-t-0 ${columns}`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <CodeFork className="shrink-0 text-fg-muted" aria-hidden />
              <code className="break-all font-medium">{rule.name}</code>
            </div>
            {rule.inherited && (
              <p className="ms-6 mt-1 text-fg-muted text-xs">
                {t('protection.inherited')}
              </p>
            )}
            {!rule.name.includes('*') && overlaps(rule.name, model.rules) && (
              <p className="ms-6 mt-1 text-fg-muted text-xs">
                {t('protection.matched')}
              </p>
            )}
          </div>
          {(['merge_access_levels', 'push_access_levels'] as const).map(
            (field) => (
              <div
                key={field}
                className="col-span-2 grid min-w-0 grid-cols-[40%_minmax(0,1fr)] items-center gap-2 md:col-span-1 md:block"
              >
                <span className="text-fg-muted text-xs md:hidden">
                  {t(
                    field === 'merge_access_levels'
                      ? 'protection.merge'
                      : 'protection.push',
                  )}
                </span>
                <div className="min-w-0">
                  <AccessSummary model={model} levels={rule[field]} />
                  {field === 'push_access_levels' && rule.allow_force_push && (
                    <p className="mt-1 text-xs">Force push ✓</p>
                  )}
                </div>
              </div>
            ),
          )}
          {model.canEdit && !rule.inherited && (
            <div className="col-start-2 row-start-1 flex justify-end gap-1 md:col-start-4">
              <button
                type="button"
                className="glass-control grid size-9 place-items-center rounded-lg"
                title={t('team.edit')}
                aria-label={t('team.edit')}
                disabled={model.busy}
                onClick={() => void model.edit(rule)}
              >
                <Pencil aria-hidden />
              </button>
              <button
                type="button"
                className="grid size-9 place-items-center rounded-lg text-fg-muted hover:bg-[var(--glass-hover)] hover:text-[var(--color-danger-fg)]"
                title={t('protection.delete')}
                aria-label={t('protection.delete')}
                disabled={model.busy}
                onClick={() => void model.remove(rule)}
              >
                <LockOpen aria-hidden />
              </button>
            </div>
          )}
        </article>
      ))}
      {model.rules.some((r) => r.name.includes('*')) && (
        <p className="flex items-start gap-2 border-[var(--glass-border)] border-t px-4 py-3 text-fg-muted text-xs">
          <CircleInfo aria-hidden className="shrink-0" />
          {t('protection.overlap')}
        </p>
      )}
    </>
  );
});
