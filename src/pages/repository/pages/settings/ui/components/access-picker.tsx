import { observer } from 'mobx-react-lite';
import type { Access } from '@/shared/api/gitlab/endpoints/protection/rules';
import { t } from '@/shared/lib/i18n';
import { UserMultiselect } from '@/shared/ui/user-multiselect/ui';
import { accessKey, type Field, granted, has } from '../../model/rules';
import type { SettingsVM } from '../../model/vm';

export const AccessPicker = observer(
  ({
    model,
    field,
    title,
  }: {
    model: SettingsVM;
    field: Field;
    title: string;
  }) => {
    const search = model.userSearch[field];
    const levels = model.draft?.[field] ?? [];
    const selected = new Set(levels.map((level) => level.user_id));
    const available = model.users
      .filter(
        (user) =>
          !selected.has(user.id) &&
          `${user.name} @${user.username}`
            .toLowerCase()
            .includes(search.trim().toLowerCase()),
      )
      .map((user) => ({ user }));
    const options: Access[] = [
      { access_level: 30 },
      { access_level: 40 },
      ...model.groups
        .filter((g) => g.group_access_level >= 30)
        .map((g) => ({ group_id: g.group_id })),
    ];
    const extra = granted(levels).filter(
      (a) => !has(options, a) && (!a.user_id || !model.names.has(a.user_id)),
    );
    return (
      <fieldset className="min-w-0 space-y-2 rounded-xl border border-[var(--glass-border)] p-3">
        <legend className="px-1 font-semibold">{title}</legend>
        <p className="break-words text-fg-muted">{model.summary(levels)}</p>
        <div className="flex max-h-32 flex-wrap gap-2 overflow-y-auto">
          {[...options, ...extra].map((a) => (
            <label
              key={accessKey(a)}
              className="flex items-center gap-1.5 break-all"
            >
              <input
                type="checkbox"
                checked={has(levels, a)}
                disabled={extra.includes(a) && !a.user_id && !a.group_id}
                onChange={() => model.toggle(field, a)}
              />
              {model.describe(a)}
            </label>
          ))}
        </div>
        <div className="flex h-64 flex-col rounded-lg border border-[var(--glass-border)]">
          <UserMultiselect
            assignedLabel={t('protection.selected')}
            availableLabel={t('team.members')}
            assigned={model.users.filter((user) => selected.has(user.id))}
            available={available}
            search={search}
            onSearch={(value) => model.setUserSearch(field, value)}
            controls={{
              canUpdate: true,
              busy: model.busy,
              toggle: (user) => model.toggle(field, { user_id: user.id }),
            }}
          />
        </div>
      </fieldset>
    );
  },
);
