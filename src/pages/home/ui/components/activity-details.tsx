import { createMemo } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { Xmark } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { Link } from '@/shared/ui/route-link/ui';
import type {
  ActivityCalendar,
  ActivityEntry,
} from '../../model/activity/calendar';
import type { ActivityPanelModel } from '../../model/activity/panel';
export const ActivityDetails = (props: {
  id: string;
  panel: ActivityPanelModel;
  calendar: ActivityCalendar;
  liveCalendar?: ActivityCalendar;
  progress?: string;
  eventHref: (event: ActivityEntry) => string | undefined;
}) => {
  const day = createMemo(
    () =>
      props.calendar.days.find(
        ({ timestamp }) => timestamp === props.panel.selectedDay,
      ) ??
      props.calendar.days.findLast(({ count }) => count > 0) ??
      props.calendar.days.find(
        ({ timestamp }) => timestamp === props.calendar.today,
      ) ??
      props.calendar.days[0],
  );
  const isToday = () => day().timestamp === props.calendar.today;
  const details = createMemo(() =>
    props.liveCalendar?.days.find(
      ({ timestamp }) => timestamp === day().timestamp,
    ),
  );
  const locale = createMemo(() => getLocale());
  const date = createMemo(
    () =>
      new Intl.DateTimeFormat(locale(), {
        day: 'numeric',
        month: 'long',
        weekday: 'short',
        timeZone: 'UTC',
      }),
  );
  const time = createMemo(
    () =>
      new Intl.DateTimeFormat(locale(), {
        timeStyle: 'short',
      }),
  );
  const range = createMemo(() =>
    new Intl.DateTimeFormat(locale(), {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }).formatRange(props.calendar.days[0].timestamp, props.calendar.today),
  );
  return (
    <GlassDialog
      ref={props.panel.dialog}
      id={props.id}
      aria-labelledby={`${props.id}-title`}
      className="home-activity-dialog"
    >
      <div class="home-activity-dialog-header">
        <div>
          <h2 id={`${props.id}-title`}>{t('home.activityTitle')}</h2>
          <p>
            {t('home.activityRange', {
              range: range(),
            })}
          </p>
          {props.progress && <p role="status">{props.progress}</p>}
        </div>
        <button
          type="button"
          class="glass-control grid size-8 shrink-0 place-items-center rounded-lg"
          aria-label={t('common.close')}
          onClick={props.panel.close}
        >
          <Xmark className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div
        role="group"
        aria-label={t('home.activityChooseDay')}
        class="home-activity-grid home-activity-calendar"
        onKeyDown={props.panel.moveDayFocus}
      >
        {props.calendar.days.map(({ timestamp, count, level, complete }) => {
          if (timestamp > props.calendar.today)
            return (
              <span
                class="home-activity-cell"
                data-level="upcoming"
                aria-hidden="true"
              />
            );
          const active = () => timestamp === day().timestamp;
          const events =
            complete || count
              ? `${complete ? '' : '≥'}${t('home.activityEventCount', {
                  count,
                })}`
              : props.progress;
          const label = `${date().format(timestamp)} · ${events}`;
          return (
            <button
              type="button"
              class="home-activity-cell"
              data-level={!complete && !count ? 'pending' : level}
              data-day={timestamp}
              title={label}
              aria-label={label}
              aria-pressed={active()}
              tabIndex={active() ? 0 : -1}
              onFocus={() => props.panel.selectDay(timestamp)}
              onClick={() => props.panel.selectDay(timestamp)}
            />
          );
        })}
      </div>
      <section class="home-activity-day" aria-labelledby={`${props.id}-day`}>
        <h3 id={`${props.id}-day`} aria-live="polite">
          {isToday()
            ? t('home.activityDayToday')
            : date().format(day().timestamp)}
          {(day().complete || day().count > 0) && (
            <span>
              {!day().complete && '≥'}
              {t('home.activityEventCount', {
                count: day().count,
              })}
            </span>
          )}
        </h3>
        {details()?.entries.length ? (
          <ul class="home-activity-events">
            {details()?.entries.map((event) => {
              const href = props.eventHref(event);
              const title =
                event.title ||
                (event.target &&
                  t('home.activityProject', {
                    id: event.target.projectId,
                  }));
              return (
                <li>
                  <time dateTime={new Date(event.time).toISOString()}>
                    {time().format(event.time)}
                  </time>
                  <div class="min-w-0">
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
          <p class="home-activity-empty">
            {details()?.complete ? t('home.activityEmptyDay') : props.progress}
          </p>
        )}
      </section>
    </GlassDialog>
  );
};
