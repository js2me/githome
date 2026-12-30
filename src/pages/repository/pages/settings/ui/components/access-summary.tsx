import { useViewModel } from 'mobx-view-model-solid';
import type { Access } from '@/shared/api/gitlab/endpoints/protection/rules';
import { accessKey } from '@/shared/lib/gitlab/protection/rules';
import { t } from '@/shared/lib/i18n';
import { Lock, Person, Persons, ShieldCheck } from '@/shared/lib/solid/icons';
import { SettingsVM } from '../../model/vm';
export const AccessSummary = (props: {
  levels: Access[];
  unprotect?: boolean;
}) => {
  const model = useViewModel(SettingsVM);

  return (
    <span class="flex min-w-0 flex-wrap items-center gap-1.5 text-sm">
      {!props.levels.length &&
        t(props.unprotect ? 'protection.implicit' : 'protection.unset')}
      {props.levels.map((level) => {
        const key = accessKey(level);
        const Icon =
          level.deploy_key_id || key.startsWith('other-')
            ? ShieldCheck
            : level.user_id
              ? Person
              : Persons;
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
