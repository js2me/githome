import { observer } from 'mobx-react-lite';
import {
  type MergeScope,
  mergeEvents,
  reviewEvents,
} from '@/entities/notifications/model/subscription';
import { t } from '@/shared/lib/i18n';
import type { RepositoryNotificationsVM } from '../../model/vm';

export const MergeOptions = observer(
  ({ model }: { model: RepositoryNotificationsVM }) => {
    const item = model.subscription;
    if (!item) return null;
    return (
      <div className="glass-panel divide-y divide-border-default rounded-xl">
        <label className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 font-semibold">
          {t('notifications.mrScope')}
          <select
            className="glass-input max-w-full rounded-lg px-3 py-2 font-normal"
            value={item.scope}
            onChange={(e) =>
              model.setScope(e.currentTarget.value as MergeScope)
            }
          >
            {(['all', 'mine', 'reviewer'] as const).map((scope) => (
              <option value={scope} key={scope}>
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
          <fieldset key={title} className="min-w-0 px-4 py-3">
            <legend className="float-start mb-2 w-full font-semibold">
              {t(title)}
            </legend>
            <div className="clear-both grid gap-x-4 sm:grid-cols-2 xl:grid-cols-3">
              {events.map((event) => (
                <label
                  className="flex min-h-9 cursor-pointer items-center gap-2 py-1.5"
                  key={event}
                >
                  <input
                    type="checkbox"
                    className="size-4 shrink-0 accent-brand"
                    checked={item.events.includes(event)}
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
  },
);
