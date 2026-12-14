import { Lock, Person, Persons } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { Access } from '@/shared/api/gitlab/endpoints/protection/rules';
import { t } from '@/shared/lib/i18n';
import { accessKey } from '../../model/rules';
import type { SettingsVM } from '../../model/vm';

export const AccessSummary = observer(
  ({ levels, model }: { levels: Access[]; model: SettingsVM }) => (
    <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm">
      {!levels.length && t('protection.unset')}
      {levels.map((level) => {
        const key = accessKey(level);
        const Icon = level.user_id ? Person : Persons;
        return key === 'role-0' ? (
          <span
            key={key}
            className="inline-flex items-center gap-1.5 text-fg-muted"
          >
            <Lock aria-hidden className="size-3.5" />
            {t('protection.none')}
          </span>
        ) : (
          <span
            key={key}
            className="inline-flex min-w-0 items-center gap-1.5 rounded-md bg-[var(--glass-selected)] px-2 py-1 font-medium text-[var(--glass-accent)] text-xs [overflow-wrap:anywhere]"
          >
            <Icon aria-hidden className="size-3.5 shrink-0" />
            {model.describe(level)}
          </span>
        );
      })}
    </span>
  ),
);
