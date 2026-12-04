import { Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { Link } from 'mobx-route/react';
import { getLocale, t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import type {
  ActivityCalendar,
  ActivityEntry,
} from '../../model/activity/calendar';
import type { ActivityPanelModel } from '../../model/activity/panel';

export const ActivityDetails = observer(
  ({
    id,
    panel,
    calendar,
    liveCalendar,
    progress,
    eventHref,
  }: {
    id: string;
    panel: ActivityPanelModel;
    calendar: ActivityCalendar;
    liveCalendar?: ActivityCalendar;
    progress?: string;
    eventHref: (event: ActivityEntry) => string | undefined;
  }) => {
    const day =
      calendar.days.find(({ timestamp }) => timestamp === panel.selectedDay) ??
      calendar.days.findLast(({ count }) => count > 0) ??
      calendar.days.find(({ timestamp }) => timestamp === calendar.today) ??
      calendar.days[0];
    const isToday = day.timestamp === calendar.today;
    const details = liveCalendar?.days.find(
      ({ timestamp }) => timestamp === day.timestamp,
    );
    const locale = getLocale();
    const date = new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      weekday: 'short',
      timeZone: 'UTC',
    });
    const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short' });
    const range = new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }).formatRange(calendar.days[0].timestamp, calendar.today);

    return (
      <GlassDialog
        ref={panel.dialog}
        id={id}
        aria-labelledby={`${id}-title`}
        className="home-activity-dialog"
      >
        <div className="home-activity-dialog-header">
          <div>
            <h2 id={`${id}-title`}>{t('home.activityTitle')}</h2>
            <p>{t('home.activityRange', { range })}</p>
            {progress && <p role="status">{progress}</p>}
          </div>
          <button
            type="button"
            className="glass-control grid size-8 shrink-0 place-items-center rounded-lg"
            aria-label={t('common.close')}
            onClick={panel.close}
          >
            <Xmark className="size-4" aria-hidden />
          </button>
        </div>
        <div
          role="group"
          aria-label={t('home.activityChooseDay')}
          className="home-activity-grid home-activity-calendar"
          onKeyDown={panel.moveDayFocus}
        >
          {calendar.days.map(({ timestamp, count, level, complete }) => {
            if (timestamp > calendar.today)
              return (
                <span
                  key={timestamp}
                  className="home-activity-cell"
                  data-level="upcoming"
                  aria-hidden
                />
              );
            const active = timestamp === day.timestamp;
            const events =
              complete || count
                ? `${complete ? '' : '≥'}${t('home.activityEventCount', { count })}`
                : progress;
            const label = `${date.format(timestamp)} · ${events}`;
            return (
              <button
                key={timestamp}
                type="button"
                className="home-activity-cell"
                data-level={!complete && !count ? 'pending' : level}
                data-day={timestamp}
                title={label}
                aria-label={label}
                aria-pressed={active}
                tabIndex={active ? 0 : -1}
                onFocus={() => panel.selectDay(timestamp)}
                onClick={() => panel.selectDay(timestamp)}
              />
            );
          })}
        </div>
        <section className="home-activity-day" aria-labelledby={`${id}-day`}>
          <h3 id={`${id}-day`} aria-live="polite">
            {isToday ? t('home.activityDayToday') : date.format(day.timestamp)}
            {(day.complete || day.count > 0) && (
              <span>
                {!day.complete && '≥'}
                {t('home.activityEventCount', { count: day.count })}
              </span>
            )}
          </h3>
          {details?.entries.length ? (
            <ul className="home-activity-events">
              {details.entries.map((event) => {
                const href = eventHref(event);
                const title =
                  event.title ||
                  (event.target &&
                    t('home.activityProject', { id: event.target.projectId }));
                return (
                  <li key={event.id}>
                    <time dateTime={new Date(event.time).toISOString()}>
                      {time.format(event.time)}
                    </time>
                    <div className="min-w-0">
                      <p>{t(`home.activityAction.${event.kind}`)}</p>
                      {title &&
                        (href ? (
                          <Link href={href}>{title}</Link>
                        ) : (
                          <span>{title}</span>
                        ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="home-activity-empty">
              {details?.complete ? t('home.activityEmptyDay') : progress}
            </p>
          )}
        </section>
      </GlassDialog>
    );
  },
);
