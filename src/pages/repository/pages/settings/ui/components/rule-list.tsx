import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { overlaps } from '../../model/rules';
import type { SettingsVM } from '../../model/vm';

export const RuleList = observer(({ model }: { model: SettingsVM }) => {
  if (!model.rules.length)
    return (
      <p className="py-6 text-center text-fg-muted">{t('protection.empty')}</p>
    );
  return (
    <>
      {model.rules.some((r) => r.name.includes('*')) && (
        <p className="text-fg-muted">{t('protection.overlap')}</p>
      )}
      <div className="divide-y divide-[var(--glass-border)]">
        {model.rules.map((rule) => (
          <article
            key={rule.name}
            className="grid items-start gap-3 py-4 md:grid-cols-[1fr_1fr_1fr_auto]"
          >
            <div className="min-w-0">
              <code className="break-all font-semibold">{rule.name}</code>
              {rule.inherited && (
                <p className="text-fg-muted text-xs">
                  {t('protection.inherited')}
                </p>
              )}
              {!rule.name.includes('*') && overlaps(rule.name, model.rules) && (
                <p className="text-fg-muted text-xs">
                  {t('protection.matched')}
                </p>
              )}
            </div>
            <div className="break-words">
              <p className="text-fg-muted text-xs">{t('protection.merge')}</p>
              {model.summary(rule.merge_access_levels)}
            </div>
            <div className="break-words">
              <p className="text-fg-muted text-xs">{t('protection.push')}</p>
              {model.summary(rule.push_access_levels)}
              {rule.allow_force_push && <p>{t('protection.force')}</p>}
            </div>
            {model.canEdit && !rule.inherited && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="glass-control rounded-lg px-3 py-1.5"
                  disabled={model.busy}
                  onClick={() => void model.edit(rule)}
                >
                  {t('team.edit')}
                </button>
                <button
                  type="button"
                  className="glass-control rounded-lg px-3 py-1.5 text-[var(--color-danger-fg)]"
                  disabled={model.busy}
                  onClick={() => void model.remove(rule)}
                >
                  {t('protection.delete')}
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
    </>
  );
});
