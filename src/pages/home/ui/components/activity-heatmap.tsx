import { ChevronRight } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import { getLocale, t } from '@/shared/lib/i18n';
import type {
  ActivityCalendar,
  ActivityEntry,
} from '../../model/activity/calendar';
import type { ActivityPanelModel } from '../../model/activity/panel';
import { ActivityDetails } from './activity-details';

export const ActivityHeatmap = observer(
  ({
    calendar: liveCalendar,
    snapshot,
    loading,
    fetching,
    eventHref,
    panel,
  }: {
    calendar?: ActivityCalendar;
    snapshot?: ActivityCalendar;
    loading: boolean;
    fetching: boolean;
    eventHref: (event: ActivityEntry) => string | undefined;
    panel: ActivityPanelModel;
  }) => {
    const dialogId = useId();
    const title = t('home.activityTitle');
    const calendar = snapshot ?? liveCalendar;
    if (!calendar) {
      return (
        <div className="home-activity home-activity-message" role="status">
          <span className="home-activity-title">{title}</span>
          {t(loading ? 'home.activityLoading' : 'home.activityUnavailable')}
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
      snapshot || calendar.partial
        ? t(
            fetching
              ? 'home.activityLoadingHistory'
              : 'home.activityIncomplete',
          )
        : undefined;
    return (
      <>
        <button
          type="button"
          className="home-activity home-activity-trigger"
          title={[t('home.activityOpen'), progress].filter(Boolean).join(' · ')}
          aria-haspopup="dialog"
          aria-controls={dialogId}
          onClick={panel.open}
        >
          <span className="home-activity-copy">
            <span className="home-activity-title">{title}</span>
            <span className="home-activity-totals">
              <span className="home-activity-total">
                <strong data-activity-today>
                  {countLabel(calendar.todayCount, calendar.todayComplete)}
                </strong>
                {t('home.activityToday')}
              </span>
              <span className="home-activity-total">
                <strong data-activity-week>
                  {countLabel(calendar.weekTotal, calendar.weekComplete)}
                </strong>
                {t('home.activityWeek')}
              </span>
            </span>
          </span>
          <span
            className="home-activity-grid home-activity-preview"
            aria-hidden
          >
            {calendar.days.map(({ timestamp, count, level, complete }) => (
              <span
                key={timestamp}
                className="home-activity-cell"
                data-level={
                  timestamp > calendar.today
                    ? 'upcoming'
                    : !complete && !count
                      ? 'pending'
                      : level
                }
              />
            ))}
          </span>
          <ChevronRight
            className="home-activity-chevron size-3.5 shrink-0 text-fg-muted"
            aria-hidden
          />
        </button>
        <ActivityDetails
          id={dialogId}
          panel={panel}
          calendar={calendar}
          liveCalendar={liveCalendar}
          progress={progress}
          eventHref={eventHref}
        />
      </>
    );
  },
);
