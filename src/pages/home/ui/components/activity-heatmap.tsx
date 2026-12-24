import { createUniqueId } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ChevronRight } from '@/shared/lib/solid/icons';
import type {
  ActivityCalendar,
  ActivityEntry,
} from '../../model/activity/calendar';
import type { ActivityPanelModel } from '../../model/activity/panel';
import { ActivityDetails } from './activity-details';
export const ActivityHeatmap = (_props: {
  calendar?: ActivityCalendar;
  snapshot?: ActivityCalendar;
  loading: boolean;
  fetching: boolean;
  eventHref: (event: ActivityEntry) => string | undefined;
  panel: ActivityPanelModel;
}) => {
  const dialogId = createUniqueId();
  const title = derived(() => t('home.activityTitle'));
  const calendar = derived(() => _props.snapshot ?? _props.calendar);
  return (
    <>
      {(() => {
        if (!calendar.value) {
          return (
            <div class="home-activity home-activity-message" role="status">
              <span class="home-activity-title">{title.value}</span>
              {t(
                _props.loading
                  ? 'home.activityLoading'
                  : 'home.activityUnavailable',
              )}
            </div>
          );
        }
        const number = new Intl.NumberFormat(getLocale());
        const countLabel = (count: number, complete: boolean) =>
          complete
            ? number.format(count)
            : count
              ? `≥${number.format(count)}`
              : '—';
        const progress =
          _props.snapshot || calendar.value.partial
            ? t(
                _props.fetching
                  ? 'home.activityLoadingHistory'
                  : 'home.activityIncomplete',
              )
            : undefined;
        return (
          <>
            <button
              type="button"
              class="home-activity home-activity-trigger"
              title={[t('home.activityOpen'), progress]
                .filter(Boolean)
                .join(' · ')}
              aria-haspopup="dialog"
              aria-controls={dialogId}
              onClick={_props.panel.open}
            >
              <span class="home-activity-copy">
                <span class="home-activity-title">{title.value}</span>
                <span class="home-activity-totals">
                  <span class="home-activity-total">
                    <strong data-activity-today>
                      {countLabel(
                        calendar.value.todayCount,
                        calendar.value.todayComplete,
                      )}
                    </strong>
                    {t('home.activityToday')}
                  </span>
                  <span class="home-activity-total">
                    <strong data-activity-week>
                      {countLabel(
                        calendar.value.weekTotal,
                        calendar.value.weekComplete,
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
                {calendar.value.days.map(
                  ({ timestamp, count, level, complete }) => (
                    <span
                      class="home-activity-cell"
                      data-level={
                        timestamp > calendar.value!.today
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
              panel={_props.panel}
              calendar={calendar.value}
              liveCalendar={_props.calendar}
              progress={progress}
              eventHref={_props.eventHref}
            />
          </>
        );
      })()}
    </>
  );
};
