import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { groupAccessLevels } from '@/shared/api/gitlab/endpoints/protection/groups/grants';
import {
  accessLabels,
  type Field,
  has,
} from '@/shared/lib/gitlab/protection/rules';
import { t } from '@/shared/lib/i18n';
import { ResourceVM } from '../../../model/vm';
import { roleLabel } from '../../model/preview';

export function GroupGrants(props: { field: Field }) {
  const editor = useViewModel(ResourceVM).groupRules!;
  const current = () => editor.draft?.[props.field] ?? [];
  const field = props.field;
  const roles = groupAccessLevels.filter(
    (level) => level !== 0 || field !== 'unprotect_access_levels',
  );
  return (
    <fieldset data-group-grants={field} class="min-w-0">
      <legend class="mb-1.5 font-medium">{t(accessLabels[field])}</legend>
      <div class="group-protection-options">
        <For each={roles}>
          {(level) => {
            const access = { access_level: level };
            return (
              <label>
                <input
                  type="checkbox"
                  data-group-level={level}
                  checked={has(current(), access)}
                  onChange={(event) => {
                    editor.grant(field, access);
                    event.currentTarget.checked = has(current(), access);
                  }}
                />
                {roleLabel(access, [])}
              </label>
            );
          }}
        </For>
      </div>
      <Show when={editor.roles.length}>
        <details class="mt-1.5">
          <summary class="cursor-pointer text-brand-ink text-sm">
            {t('groupRules.custom')} ·{' '}
            {current().filter((grant) => grant.member_role_id).length}
          </summary>
          <div class="group-protection-options mt-1.5">
            <For each={editor.roles}>
              {(role) => {
                const item = { member_role_id: role.id };
                return (
                  <label>
                    <input
                      type="checkbox"
                      data-custom-role={role.id}
                      checked={has(current(), item)}
                      onChange={() => editor.grant(field, item)}
                    />
                    {roleLabel(item, editor.roles)}
                  </label>
                );
              }}
            </For>
          </div>
        </details>
      </Show>
    </fieldset>
  );
}
