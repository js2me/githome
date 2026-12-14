import { Check, ChevronDown, Persons } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { Access } from '@/shared/api/gitlab/endpoints/protection/rules';
import { t } from '@/shared/lib/i18n';
import { Popup } from '@/shared/ui/popup/ui';
import { UserMultiselect } from '@/shared/ui/user-multiselect/ui';
import { accessKey, type Field, granted, has } from '../../model/rules';
import type { SettingsVM } from '../../model/vm';
import { AccessSummary } from './access-summary';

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
    const open = model.picker === field;
    const search = model.search;
    const levels = model.draft?.[field] ?? [];
    const selected = new Set(levels.map((level) => level.user_id));
    const available = (open ? model.users : [])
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
      <Popup isOpen={open} onClose={model.closePicker} className="min-w-0">
        <Popup.Trigger>
          {(ref) => (
            <button
              type="button"
              ref={ref}
              data-access={field}
              aria-labelledby={`${field} ${field}-value`}
              aria-haspopup="dialog"
              aria-expanded={open}
              className="glass-control flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-start"
              onClick={() => model.togglePicker(field)}
            >
              <span id={`${field}-value`} className="min-w-0">
                <AccessSummary model={model} levels={levels} />
              </span>
              <ChevronDown aria-hidden className="shrink-0" />
            </button>
          )}
        </Popup.Trigger>
        <Popup.Panel
          floating
          ariaLabel={title}
          className="flex w-[26rem] flex-col overflow-auto p-0! [--popup-max-height:26rem]"
        >
          <div className="flex items-center gap-1 border-[var(--glass-border)] border-b p-2 text-sm">
            {[false, true].map((roles) => (
              <button
                type="button"
                key={String(roles)}
                aria-pressed={model.showRoles === roles}
                className="rounded-lg px-2.5 py-1.5 font-medium text-fg-muted aria-pressed:bg-[var(--glass-selected)] aria-pressed:text-[var(--glass-accent)]"
                onClick={() => model.setRoles(roles)}
              >
                {t(roles ? 'protection.roles' : 'team.members')}
              </button>
            ))}
            <button
              type="button"
              className="ms-auto rounded-lg px-2 py-1.5 font-semibold text-[var(--glass-accent)] hover:bg-[var(--glass-hover)]"
              onClick={model.closePicker}
            >
              {t('protection.done')}
            </button>
          </div>
          {model.showRoles ? (
            <div className="min-h-0 overflow-y-auto p-2">
              {[...options, ...extra].map((a) => (
                <button
                  type="button"
                  key={accessKey(a)}
                  aria-pressed={has(levels, a)}
                  disabled={extra.includes(a) && !a.user_id && !a.group_id}
                  className="flex w-full items-center gap-2 rounded-lg p-2.5 text-start text-sm hover:bg-[var(--glass-hover)] disabled:opacity-60 aria-pressed:bg-[var(--glass-selected)]"
                  onClick={() => model.toggle(field, a)}
                >
                  <Persons aria-hidden className="shrink-0 text-fg-muted" />
                  <span className="flex-1 break-all">{model.describe(a)}</span>
                  {has(levels, a) && <Check aria-hidden />}
                </button>
              ))}
            </div>
          ) : (
            <UserMultiselect
              autoFocusInput={model.focusInput}
              assignedLabel={t('protection.selected')}
              availableLabel={t('team.members')}
              assigned={model.users.filter((user) => selected.has(user.id))}
              available={available}
              search={search}
              onSearch={model.filter}
              controls={{
                canUpdate: true,
                busy: model.busy,
                toggle: (user) => model.toggle(field, { user_id: user.id }),
              }}
            />
          )}
        </Popup.Panel>
      </Popup>
    );
  },
);
