import {
  type MergeScope,
  mergeEvents,
  reviewEvents,
} from '@/entities/notifications/model/subscription';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import type { RepositoryNotificationsVM } from '../../model/vm';
export const MergeOptions = ({
  model,
}: {
  model: RepositoryNotificationsVM;
}) => {
  const item = derived(() => model.subscription);
  return (
    <>
      {(() => {
        if (!item.value) return null;
        return (
          <div class="glass-panel divide-y divide-border-default rounded-xl">
            <label class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 font-semibold">
              {t('notifications.mrScope')}
              <select
                class="glass-input max-w-full rounded-lg px-3 py-2 font-normal"
                value={item.value.scope}
                onChange={(e) =>
                  model.setScope(e.currentTarget.value as MergeScope)
                }
              >
                {(['all', 'mine', 'reviewer'] as const).map((scope) => (
                  <option value={scope}>
                    {t(`notifications.scope.${scope}`)}
                  </option>
                ))}
              </select>
            </label>
            {(
              [
                ['common.mergeRequests', mergeEvents],
                ['review.review', reviewEvents],
              ] as const
            ).map(([title, events]) => (
              <fieldset class="min-w-0 px-4 py-3">
                <legend class="float-start mb-2 w-full font-semibold">
                  {t(title)}
                </legend>
                <div class="clear-both grid gap-x-4 sm:grid-cols-2 xl:grid-cols-3">
                  {events.map((event) => (
                    <label class="flex min-h-9 cursor-pointer items-center gap-2 py-1.5">
                      <input
                        type="checkbox"
                        class="size-4 shrink-0 accent-brand"
                        checked={item.value!.events.includes(event)}
                        onChange={() => model.toggleEvent(event)}
                      />
                      {t(`notifications.${event}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        );
      })()}
    </>
  );
};
