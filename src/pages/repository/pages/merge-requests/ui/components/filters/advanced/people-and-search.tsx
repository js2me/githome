import { For, Show } from 'solid-js';
import { presence } from '@/shared/lib/gitlab/merge-request-list/advanced';
import { t } from '@/shared/lib/i18n';
import {
  type FilterDraft,
  fieldLabels,
  scopeNames,
} from '../../../../model/filters/advanced';
import { FilterField } from '../field';

const people = [
  ['approved_by', 'mrExtra.usernames'],
  ['approver_ids', 'mrExtra.userIds'],
  ['merge_user', 'mrMetadata.searchUsers'],
  ['reaction', 'mrExtra.reaction'],
] as const;

export function PeopleAndSearch(
  props: FilterDraft & { mine: boolean; group?: boolean },
) {
  return (
    <>
      <label class="gh-field">
        {t('mrExtra.search_in')}
        <select
          class="gh-input"
          name="search_in"
          value={props.filters.search_in ?? ''}
          onChange={({ currentTarget }) =>
            props.patch({ search_in: currentTarget.value })
          }
        >
          <option value="">{t('mrFilters.title')}</option>
          <option value="description">{t('mrExtra.description')}</option>
          <option value="title,description">{t('mrExtra.both')}</option>
        </select>
      </label>
      <label class="gh-field">
        {t('mrExtra.scope')}
        <select
          class="gh-input"
          name="scope"
          disabled={props.mine}
          value={props.mine ? 'created_by_me' : (props.filters.scope ?? '')}
          onChange={({ currentTarget }) =>
            props.patch({ scope: currentTarget.value })
          }
        >
          <option value="">{t('issues.state.all')}</option>
          <For each={scopeNames}>
            {(scope) => <option value={scope}>{t(`mrExtra.${scope}`)}</option>}
          </For>
        </select>
      </label>
      <For each={people}>
        {([name, placeholder]) => (
          <FilterField
            name={name}
            label={t(fieldLabels[name])}
            placeholder={name === 'reaction' ? 'thumbsup' : t(placeholder)}
            value={props.filters[name] ?? ''}
            multiple={name === 'approved_by' || name === 'approver_ids'}
            presence={
              name === 'merge_user' ? undefined : presence(props.filters[name])
            }
            onPresence={
              name === 'merge_user'
                ? undefined
                : (value) => props.patch({ [name]: value })
            }
            onChange={(value) => props.patch({ [name]: value })}
          />
        )}
      </For>
      <label class="gh-field">
        {t('mrExtra.environment')}
        <input
          type="text"
          class="gh-input"
          name="environment"
          value={props.filters.environment ?? ''}
          placeholder="production"
          onInput={({ currentTarget }) =>
            props.patch({ environment: currentTarget.value })
          }
        />
      </label>
      <Show when={props.group}>
        <FilterField
          name="source_project_id"
          label={t('mrExtra.sourceProject')}
          placeholder={t('mrExtra.projectHint')}
          value={props.filters.source_project_id ?? ''}
          onChange={(value) => props.patch({ source_project_id: value })}
        />
        <label class="col-span-full flex items-center gap-2 text-sm">
          <input
            class="size-4 accent-brand"
            name="non_archived"
            type="checkbox"
            checked={props.filters.non_archived === 'false'}
            onChange={({ currentTarget }) =>
              props.patch({
                non_archived: currentTarget.checked ? 'false' : '',
              })
            }
          />
          {t('mrExtra.includeArchived')}
        </label>
      </Show>
      <p class="col-span-full text-fg-muted text-xs">{t('mrExtra.hint')}</p>
    </>
  );
}
