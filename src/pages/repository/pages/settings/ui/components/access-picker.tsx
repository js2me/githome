import type { Access } from '@/shared/api/gitlab/endpoints/protection/rules';
import { t } from '@/shared/lib/i18n';
import { bindElement, derived } from '@/shared/lib/solid/dom';
import { Check, ChevronDown, Persons } from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import { UserMultiselect } from '@/shared/ui/user-multiselect/ui';
import { type Field, granted, has } from '../../model/rules';
import type { SettingsVM } from '../../model/vm';
import { AccessSummary } from './access-summary';
export const AccessPicker = (_props: {
  model: SettingsVM;
  field: Field;
  title: string;
}) => {
  const model = _props.model;
  const open = derived(() => model.picker === _props.field);
  const search = derived(() => model.search);
  const levels = derived(() => model.draft?.[_props.field] ?? []);
  const selected = derived(
    () => new Set(levels.value.map((level) => level.user_id)),
  );
  const available = derived(() =>
    (open.value ? model.users : [])
      .filter(
        (user) =>
          !selected.value.has(user.id) &&
          `${user.name} @${user.username}`
            .toLowerCase()
            .includes(search.value.trim().toLowerCase()),
      )
      .map((user) => ({
        user,
      })),
  );
  const options: Access[] = [
    {
      access_level: 30,
    },
    {
      access_level: 40,
    },
    ...model.groups
      .filter((g) => g.group_access_level >= 30)
      .map((g) => ({
        group_id: g.group_id,
      })),
  ];
  const extra = derived(() =>
    granted(levels.value).filter(
      (a) => !has(options, a) && (!a.user_id || !model.names.has(a.user_id)),
    ),
  );
  return (
    <Popup isOpen={open.value} onClose={model.closePicker} className="min-w-0">
      <Popup.Trigger>
        {(ref) => (
          <button
            type="button"
            ref={(element) => bindElement(element, () => ref)}
            data-access={_props.field}
            aria-labelledby={`${_props.field} ${_props.field}-value`}
            aria-haspopup="dialog"
            aria-expanded={open.value}
            class="glass-control flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-start"
            onClick={() => model.togglePicker(_props.field)}
          >
            <span id={`${_props.field}-value`} class="min-w-0">
              <AccessSummary model={model} levels={levels.value} />
            </span>
            <ChevronDown aria-hidden="true" className="shrink-0" />
          </button>
        )}
      </Popup.Trigger>
      <Popup.Panel
        floating
        ariaLabel={_props.title}
        className="flex w-[26rem] flex-col overflow-auto p-0! [--popup-max-height:26rem]"
      >
        <div class="flex items-center gap-1 border-[var(--glass-border)] border-b p-2 text-sm">
          {[false, true].map((roles) => (
            <button
              type="button"
              aria-pressed={model.showRoles === roles}
              class="rounded-lg px-2.5 py-1.5 font-medium text-fg-muted aria-pressed:bg-[var(--glass-selected)] aria-pressed:text-[var(--glass-accent)]"
              onClick={() => model.setRoles(roles)}
            >
              {t(roles ? 'protection.roles' : 'team.members')}
            </button>
          ))}
          <button
            type="button"
            class="ms-auto rounded-lg px-2 py-1.5 font-semibold text-[var(--glass-accent)] hover:bg-[var(--glass-hover)]"
            onClick={model.closePicker}
          >
            {t('protection.done')}
          </button>
        </div>
        {model.showRoles ? (
          <div class="min-h-0 overflow-y-auto p-2">
            {[...options, ...extra.value].map((a) => (
              <button
                type="button"
                aria-pressed={has(levels.value, a)}
                disabled={extra.value.includes(a) && !a.user_id && !a.group_id}
                class="flex w-full items-center gap-2 rounded-lg p-2.5 text-start text-sm hover:bg-[var(--glass-hover)] disabled:opacity-60 aria-pressed:bg-[var(--glass-selected)]"
                onClick={() => model.toggle(_props.field, a)}
              >
                <Persons
                  aria-hidden="true"
                  className="shrink-0 text-fg-muted"
                />
                <span class="flex-1 break-all">{model.describe(a)}</span>
                {has(levels.value, a) && <Check aria-hidden="true" />}
              </button>
            ))}
          </div>
        ) : (
          <UserMultiselect
            autofocusInput={model.focusInput}
            assignedLabel={t('protection.selected')}
            availableLabel={t('team.members')}
            assigned={model.users.filter((user) => selected.value.has(user.id))}
            available={available.value}
            search={search.value}
            onSearch={model.filter}
            controls={{
              canUpdate: true,
              busy: model.busy,
              toggle: (user) =>
                model.toggle(_props.field, {
                  user_id: user.id,
                }),
            }}
          />
        )}
      </Popup.Panel>
    </Popup>
  );
};
