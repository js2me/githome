import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, For } from 'solid-js';
import { accessLabels, type Field } from '@/shared/lib/gitlab/protection/rules';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ChevronDown } from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import { UserMultiselect } from '@/shared/ui/user-multiselect/ui';
import { type AccessTab, SettingsVM } from '../../model/vm';
import { AccessSummary } from './access-summary';

import { GrantList } from './protection/grant-list';

const tabs = {
  members: 'team.members',
  roles: 'protection.roles',
  keys: 'protection.keys',
} as const;
const names = Object.keys(tabs) as AccessTab[];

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
  const availableTabs = () =>
    names.filter((name) => {
      if (name === 'keys') return props.field === 'push_access_levels';
      if (name === 'members') return model.features.members;
      return true;
    });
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
              <AccessSummary
                levels={levels()}
                unprotect={
                  props.field === 'unprotect_access_levels' &&
                  !model.missingUnprotect
                }
              />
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
        <div class="flex shrink-0 flex-wrap items-center gap-1 border-[var(--glass-border)] border-b p-2 text-sm max-sm:text-xs">
          <For each={availableTabs()}>
            {(tab) => (
              <button
                type="button"
                data-tab={tab}
                aria-pressed={model.tab === tab}
                class="min-h-9 rounded-lg px-2.5 py-1.5 font-medium text-fg-muted aria-pressed:bg-[var(--glass-selected)] aria-pressed:text-[var(--glass-accent)] max-sm:px-1.5"
                onClick={() => model.setTab(tab)}
              >
                {t(tabs[tab])}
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
        {model.tab !== 'members' ? (
          <GrantList field={props.field} />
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
