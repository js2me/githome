import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, For } from 'solid-js';
import type { Access } from '@/shared/api/gitlab/endpoints/protection/rules';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { Check, ChevronDown, Persons } from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import { UserMultiselect } from '@/shared/ui/user-multiselect/ui';
import { accessLabels, type Field, granted, has } from '../../model/rules';
import { SettingsVM } from '../../model/vm';
import { AccessSummary } from './access-summary';

const roleModes = [false, true] as const;

export const AccessPicker = (props: { field: Field }) => {
  const model = useViewModel(SettingsVM);

  const open = () => model.picker === props.field;

  const levels = () => model.draft?.[props.field] ?? [];
  const selected = createMemo(
    () => new Set(levels().map((level) => level.user_id)),
  );
  const available = createMemo(() =>
    (open() ? model.users : [])
      .filter(
        (user) =>
          !selected().has(user.id) &&
          `${user.name} @${user.username}`
            .toLowerCase()
            .includes(model.search.trim().toLowerCase()),
      )
      .map((user) => ({
        user,
      })),
  );
  const options = createMemo<Access[]>(() => [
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
  ]);
  const extra = createMemo(() =>
    granted(levels()).filter(
      (a) => !has(options(), a) && (!a.user_id || !model.names.has(a.user_id)),
    ),
  );
  return (
    <Popup isOpen={open()} onClose={model.closePicker} className="min-w-0">
      <Popup.Trigger>
        {(ref) => (
          <button
            type="button"
            ref={(element) => bindElement(element, () => ref)}
            data-access={props.field}
            aria-labelledby={`${props.field} ${props.field}-value`}
            aria-haspopup="dialog"
            aria-expanded={open()}
            class="glass-control flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-start"
            onClick={() => model.togglePicker(props.field)}
          >
            <span id={`${props.field}-value`} class="min-w-0">
              <AccessSummary levels={levels()} />
            </span>
            <ChevronDown aria-hidden="true" className="shrink-0" />
          </button>
        )}
      </Popup.Trigger>
      <Popup.Panel
        floating
        ariaLabel={t(accessLabels[props.field])}
        className="flex w-[26rem] flex-col overflow-auto p-0! [--popup-max-height:26rem]"
      >
        <div class="flex items-center gap-1 border-[var(--glass-border)] border-b p-2 text-sm">
          <For each={roleModes}>
            {(roles) => (
              <button
                type="button"
                aria-pressed={model.showRoles === roles}
                class="rounded-lg px-2.5 py-1.5 font-medium text-fg-muted aria-pressed:bg-[var(--glass-selected)] aria-pressed:text-[var(--glass-accent)]"
                onClick={() => model.setRoles(roles)}
              >
                {t(roles ? 'protection.roles' : 'team.members')}
              </button>
            )}
          </For>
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
            <For each={[...options(), ...extra()]}>
              {(a) => (
                <button
                  type="button"
                  aria-pressed={has(levels(), a)}
                  disabled={extra().includes(a) && !a.user_id && !a.group_id}
                  class="flex w-full items-center gap-2 rounded-lg p-2.5 text-start text-sm hover:bg-[var(--glass-hover)] disabled:opacity-60 aria-pressed:bg-[var(--glass-selected)]"
                  onClick={() => model.toggle(props.field, a)}
                >
                  <Persons
                    aria-hidden="true"
                    className="shrink-0 text-fg-muted"
                  />
                  <span class="flex-1 break-all">{model.describe(a)}</span>
                  {has(levels(), a) && <Check aria-hidden="true" />}
                </button>
              )}
            </For>
          </div>
        ) : (
          <UserMultiselect
            autofocusInput={model.focusInput}
            assignedLabel={t('protection.selected')}
            availableLabel={t('team.members')}
            assigned={model.users.filter((user) => selected().has(user.id))}
            available={available()}
            search={model.search}
            onSearch={model.filter}
            controls={{
              canUpdate: true,
              busy: model.busy,
              toggle: (user) =>
                model.toggle(props.field, {
                  user_id: user.id,
                }),
            }}
          />
        )}
      </Popup.Panel>
    </Popup>
  );
};
