import type { Access } from '@/shared/api/gitlab/endpoints/protection/rules';
import { t } from '@/shared/lib/i18n';
import { Lock, Person, Persons } from '@/shared/lib/solid/icons';
import { accessKey } from '../../model/rules';
import type { SettingsVM } from '../../model/vm';
export const AccessSummary = (_props: {
  levels: Access[];
  model: SettingsVM;
}) => {
  const model = _props.model;
  return (
    <span class="flex min-w-0 flex-wrap items-center gap-1.5 text-sm">
      {!_props.levels.length && t('protection.unset')}
      {_props.levels.map((level) => {
        const key = accessKey(level);
        const Icon = level.user_id ? Person : Persons;
        return key === 'role-0' ? (
          <span class="inline-flex items-center gap-1.5 text-fg-muted">
            <Lock aria-hidden="true" className="size-3.5" />
            {t('protection.none')}
          </span>
        ) : (
          <span class="inline-flex min-w-0 items-center gap-1.5 rounded-md bg-[var(--glass-selected)] px-2 py-1 font-medium text-[var(--glass-accent)] text-xs [overflow-wrap:anywhere]">
            <Icon aria-hidden="true" className="size-3.5 shrink-0" />
            {model.describe(level)}
          </span>
        );
      })}
    </span>
  );
};
