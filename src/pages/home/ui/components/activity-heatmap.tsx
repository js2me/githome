import { createMemo, createUniqueId, Show } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { ChevronRight } from '@/shared/lib/solid/icons';
import type {
  ActivityCalendar,
  ActivityEntry,
} from '../../model/activity/calendar';
import type { ActivityPanelModel } from '../../model/activity/panel';
import { ActivityDetails } from './activity-details';
export const ActivityHeatmap = (props: {
  calendar?: ActivityCalendar;
  snapshot?: ActivityCalendar;
  loading: boolean;
  fetching: boolean;
  eventHref: (event: ActivityEntry) => string | undefined;
  panel: ActivityPanelModel;
}) => {
  const dialogId = createUniqueId();
  const title = createMemo(() => t('home.activityTitle'));
  const number = createMemo(() => new Intl.NumberFormat(getLocale()));
  const countLabel = (count: number, complete: boolean) =>
    complete
      ? number().format(count)
      : count
        ? `≥${number().format(count)}`
        : '—';
  return (
    <Show
      when={props.snapshot ?? props.calendar}
      fallback={
        <div class="home-activity home-activity-message" role="status">
          <span class="home-activity-title">{title()}</span>
          {t(
            props.loading ? 'home.activityLoading' : 'home.activityUnavailable',
          )}
        </div>
      }
    >
      {(calendar) => {
        const progress = createMemo(() =>
          props.snapshot || calendar().partial
            ? t(
                props.fetching
                  ? 'home.activityLoadingHistory'
                  : 'home.activityIncomplete',
              )
            : undefined,
        );
        return (
          <>
            <button
              type="button"
              class="home-activity home-activity-trigger"
              title={[t('home.activityOpen'), progress()]
                .filter(Boolean)
                .join(' · ')}
              aria-haspopup="dialog"
              aria-controls={dialogId}
              onClick={props.panel.open}
            >
              <span class="home-activity-copy">
                <span class="home-activity-title">{title()}</span>
                <span class="home-activity-totals">
                  <span class="home-activity-total">
                    <strong data-activity-today>
                      {countLabel(
                        calendar().todayCount,
                        calendar().todayComplete,
                      )}
                    </strong>
                    {t('home.activityToday')}
                  </span>
                  <span class="home-activity-total">
                    <strong data-activity-week>
                      {countLabel(
                        calendar().weekTotal,
                        calendar().weekComplete,
                      )}
                    </strong>
                    {t('home.activityWeek')}
                  </span>
                </span>
              </span>
              <span
                class="home-activity-grid home-activity-preview"
                aria-hidden="true"
              >
                {calendar().days.map(
                  ({ timestamp, count, level, complete }) => (
                    <span
                      class="home-activity-cell"
                      data-level={
                        timestamp > calendar().today
                          ? 'upcoming'
                          : !complete && !count
                            ? 'pending'
                            : level
                      }
                    />
                  ),
                )}
              </span>
              <ChevronRight
                className="home-activity-chevron size-3.5 shrink-0 text-fg-muted"
                aria-hidden="true"
              />
            </button>
            <ActivityDetails
              id={dialogId}
              panel={props.panel}
              calendar={calendar()}
              liveCalendar={props.calendar}
              progress={progress()}
              eventHref={props.eventHref}
            />
          </>
        );
      }}
    </Show>
  );
};
