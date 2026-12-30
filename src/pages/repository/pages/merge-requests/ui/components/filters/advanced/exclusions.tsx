import { For } from 'solid-js';
import {
  excludedFields,
  presence,
} from '@/shared/lib/gitlab/merge-request-list/advanced';
import { t } from '@/shared/lib/i18n';
import {
  type FilterDraft,
  fieldLabels,
} from '../../../../model/filters/advanced';
import { FilterField } from '../field';

export function Exclusions(props: FilterDraft) {
  return (
    <>
      <p class="col-span-full text-fg-muted text-sm">
        {t('mrExtra.excludeHint')}
      </p>
      <For each={excludedFields}>
        {(field) => {
          const allowPresence = [
            'not_labels',
            'not_reaction',
            'not_milestone',
          ].includes(field);
          return (
            <FilterField
              name={field}
              label={t(fieldLabels[field])}
              placeholder={
                field === 'not_reaction'
                  ? 'thumbsup'
                  : t(
                      field === 'not_labels'
                        ? 'mrFilters.findLabels'
                        : field === 'not_milestone'
                          ? 'mrManage.findMilestone'
                          : 'mrMetadata.searchUsers',
                    )
              }
              multiple={field === 'not_labels' || field === 'not_assignee'}
              presence={
                allowPresence ? presence(props.filters[field]) : undefined
              }
              onPresence={
                allowPresence
                  ? (value) => props.patch({ [field]: value })
                  : undefined
              }
              value={props.filters[field] ?? ''}
              onChange={(value) => props.patch({ [field]: value })}
            />
          );
        }}
      </For>
    </>
  );
}
