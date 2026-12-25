import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import {
  type MergeScope,
  mergeEvents,
  reviewEvents,
} from '@/entities/notifications/model/subscription';
import { t } from '@/shared/lib/i18n';
import type { RepositoryNotificationsVM } from '../../model/vm';

const scopes = ['all', 'mine', 'reviewer'] as const;
const eventGroups = [
  ['common.mergeRequests', mergeEvents],
  ['review.review', reviewEvents],
] as const;

export const MergeOptions = () => {
  const model = useViewModel<RepositoryNotificationsVM>();

  return (
    <>
      {model.subscription && (
        <div class="glass-panel divide-y divide-border-default rounded-xl">
          <label class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 font-semibold">
            {t('notifications.mrScope')}
            <select
              class="glass-input max-w-full rounded-lg px-3 py-2 font-normal"
              value={model.subscription.scope}
              onChange={(e) =>
                model.setScope(e.currentTarget.value as MergeScope)
              }
            >
              <For each={scopes}>
                {(scope) => (
                  <option value={scope}>
                    {t(`notifications.scope.${scope}`)}
                  </option>
                )}
              </For>
            </select>
          </label>
          <For each={eventGroups}>
            {([title, events]) => (
              <fieldset class="min-w-0 px-4 py-3">
                <legend class="float-start mb-2 w-full font-semibold">
                  {t(title)}
                </legend>
                <div class="clear-both grid gap-x-4 sm:grid-cols-2 xl:grid-cols-3">
                  <For each={events}>
                    {(event) => (
                      <label class="flex min-h-9 cursor-pointer items-center gap-2 py-1.5">
                        <input
                          type="checkbox"
                          class="size-4 shrink-0 accent-brand"
                          checked={model.subscription!.events.includes(event)}
                          onChange={() => model.toggleEvent(event)}
                        />
                        {t(`notifications.${event}`)}
                      </label>
                    )}
                  </For>
                </div>
              </fieldset>
            )}
          </For>
        </div>
      )}
    </>
  );
};
