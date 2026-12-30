import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { TimeTracking } from '@/features/manage-merge-request/time-tracking/ui';
import { formatDuration } from '@/shared/api/gitlab/endpoints/merge-requests/time-tracking/duration';
import { t } from '@/shared/lib/i18n';
import { ChevronRight, Clock } from '@/shared/lib/solid/icons';
import { MergeRequestDetailVM } from '../../../../model/merge-request-detail';

export function MrTime() {
  const detail = useViewModel(MergeRequestDetailVM);
  const info = detail.parentViewModel.mrInfo;
  const label = () => {
    const stats = detail.timeScope?.request.time_stats;
    if (!stats) return '';
    const spent =
      stats.human_total_time_spent ||
      formatDuration(stats.total_time_spent ?? 0);
    const estimate =
      stats.human_time_estimate ||
      (stats.time_estimate ? formatDuration(stats.time_estimate) : '');
    return estimate ? [spent, estimate].join(' / ') : spent;
  };
  return (
    <Show when={detail.timeScope}>
      {(target) => (
        <>
          <Show when={target().request.time_stats}>
            <button
              type="button"
              class="gh-btn gh-btn-sm gh-btn-quiet mr-time-open"
              data-time-open
              onClick={detail.openTime}
              aria-haspopup="dialog"
              title={t('mrTime.report')}
            >
              <Clock aria-hidden="true" />
              <span>{t('issues.time')}</span>
              <span
                class="mr-time-preview-label truncate text-fg-muted"
                dir="ltr"
              >
                {label()}
              </span>
              <ChevronRight aria-hidden="true" />
            </button>
          </Show>
          <Show when={detail.timeOpen}>
            <TimeTracking
              request={target().request}
              connection={target().connection}
              project={target().project}
              userId={info.currentUserId}
              onClose={detail.closeTime}
              onChanged={() =>
                void info.refreshMetadata().catch(() => undefined)
              }
            />
          </Show>
        </>
      )}
    </Show>
  );
}
