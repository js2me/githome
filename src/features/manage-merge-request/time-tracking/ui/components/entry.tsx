import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import type { TimeEntry } from '@/shared/api/gitlab/endpoints/merge-requests/time-tracking/contracts';
import { formatDuration } from '@/shared/api/gitlab/endpoints/merge-requests/time-tracking/duration';
import { getLocale, t } from '@/shared/lib/i18n';
import { TrashBin } from '@/shared/lib/solid/icons';
import { TimeTrackingVM } from '../../model/vm';

export function EntryRow(props: { entry: TimeEntry }) {
  const model = useViewModel(TimeTrackingVM);
  const item = props.entry;
  const title = () =>
    `${t('mrTime.remove')} · @${item.user.username} · ${formatDuration(item.seconds)}`;
  return (
    <div class="mr-time-entry" data-time-entry={item.id}>
      <div class="min-w-0">
        <div class="flex flex-wrap items-baseline gap-x-1">
          <strong class="font-medium">{item.user.name}</strong>
          <span class="text-fg-muted text-xs">@{item.user.username}</span>
        </div>
        {item.spentAt && (
          <time class="text-fg-muted text-xs" dateTime={item.spentAt}>
            {new Date(item.spentAt).toLocaleString(getLocale(), {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </time>
        )}
        {item.summary && <p class="mt-1 whitespace-pre-wrap">{item.summary}</p>}
      </div>
      <strong dir="ltr" class="tabular-nums">
        {formatDuration(item.seconds)}
      </strong>
      <Show when={item.canDelete && model.pane === 'report'}>
        <button
          type="button"
          class="gh-btn gh-btn-quiet gh-btn-icon"
          disabled={model.busy || !model.online || model.blocked}
          aria-label={title()}
          title={title()}
          onClick={() => model.begin('delete', item)}
          data-time-delete
        >
          <TrashBin aria-hidden="true" />
        </button>
      </Show>
    </div>
  );
}
