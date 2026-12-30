import { For } from 'solid-js';
import {
  type DateField,
  localDateTime,
  parseDateTime,
  periods,
} from '@/shared/lib/gitlab/merge-request-list/advanced';
import { t } from '@/shared/lib/i18n';
import type { FilterDraft } from '../../../../model/filters/advanced';

export function DateRanges(props: FilterDraft) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <>
      <p class="col-span-full text-fg-muted text-xs">
        {t('mrExtra.timezone', { zone })}
      </p>
      <For each={periods}>
        {(period) => (
          <fieldset class="col-span-full min-w-0">
            <legend class="mb-1.5 font-medium text-sm">
              {t(`mrExtra.${period}`)}
            </legend>
            <div class="grid min-w-0 gap-2 min-[550px]:grid-cols-2">
              <For each={['after', 'before'] as const}>
                {(boundary) => {
                  const field: DateField = `${period}_${boundary}`;
                  return (
                    <label class="grid min-w-0 gap-1 text-fg-muted text-xs">
                      {t(`mrExtra.${boundary}`)}
                      <input
                        class="gh-input min-w-0 max-w-full text-fg-default"
                        type="datetime-local"
                        name={field}
                        step="1"
                        value={localDateTime(props.filters[field])}
                        onChange={({ currentTarget }) =>
                          props.patch({
                            [field]: parseDateTime(currentTarget.value) ?? '',
                          })
                        }
                      />
                    </label>
                  );
                }}
              </For>
            </div>
          </fieldset>
        )}
      </For>
    </>
  );
}
