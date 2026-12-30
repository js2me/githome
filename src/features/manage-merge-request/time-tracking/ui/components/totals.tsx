import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { formatDuration } from '@/shared/api/gitlab/endpoints/merge-requests/time-tracking/duration';
import { t } from '@/shared/lib/i18n';
import { TimeTrackingVM } from '../../model/vm';

export function TimeTotals() {
  const model = useViewModel(TimeTrackingVM);
  return (
    <Show when={model.report?.stats} keyed>
      {(stats) => {
        const spent = stats.total_time_spent,
          estimate = stats.time_estimate;
        const delta = estimate - spent;
        return (
          <div
            class="mr-time-totals"
            data-over={(delta < 0 && estimate > 0) || undefined}
            data-time-totals
          >
            <dl>
              <div>
                <dt>{t('issues.spent')}</dt>
                <dd>{stats.human_total_time_spent || formatDuration(spent)}</dd>
              </div>
              <div>
                <dt>{t('issues.estimate')}</dt>
                <dd>
                  {stats.human_time_estimate ||
                    (estimate ? formatDuration(estimate) : '—')}
                </dd>
              </div>
              <Show when={!!estimate}>
                <div>
                  <dt>{t(delta < 0 ? 'mrTime.over' : 'mrTime.remaining')}</dt>
                  <dd>{formatDuration(Math.abs(delta))}</dd>
                </div>
              </Show>
            </dl>
            <Show when={!!estimate}>
              <progress
                max={estimate}
                value={Math.max(0, Math.min(estimate, spent))}
                aria-label={t('issues.spent')}
              />
            </Show>
          </div>
        );
      }}
    </Show>
  );
}
