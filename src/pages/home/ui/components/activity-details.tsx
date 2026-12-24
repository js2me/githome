import { getLocale, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { Xmark } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { Link } from '@/shared/ui/route-link/ui';
import type {
  ActivityCalendar,
  ActivityEntry,
} from '../../model/activity/calendar';
import type { ActivityPanelModel } from '../../model/activity/panel';
export const ActivityDetails = (_props: {
  id: string;
  panel: ActivityPanelModel;
  calendar: ActivityCalendar;
  liveCalendar?: ActivityCalendar;
  progress?: string;
  eventHref: (event: ActivityEntry) => string | undefined;
}) => {
  const day = derived(
    () =>
      _props.calendar.days.find(
        ({ timestamp }) => timestamp === _props.panel.selectedDay,
      ) ??
      _props.calendar.days.findLast(({ count }) => count > 0) ??
      _props.calendar.days.find(
        ({ timestamp }) => timestamp === _props.calendar.today,
      ) ??
      _props.calendar.days[0],
  );
  const isToday = derived(() => day.value.timestamp === _props.calendar.today);
  const details = derived(() =>
    _props.liveCalendar?.days.find(
      ({ timestamp }) => timestamp === day.value.timestamp,
    ),
  );
  const locale = derived(() => getLocale());
  const date = derived(
    () =>
      new Intl.DateTimeFormat(locale.value, {
        day: 'numeric',
        month: 'long',
        weekday: 'short',
        timeZone: 'UTC',
      }),
  );
  const time = derived(
    () =>
      new Intl.DateTimeFormat(locale.value, {
        timeStyle: 'short',
      }),
  );
  const range = derived(() =>
    new Intl.DateTimeFormat(locale.value, {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }).formatRange(_props.calendar.days[0].timestamp, _props.calendar.today),
  );
  return (
    <GlassDialog
      ref={_props.panel.dialog}
      id={_props.id}
      aria-labelledby={`${_props.id}-title`}
      className="home-activity-dialog"
    >
      <div class="home-activity-dialog-header">
        <div>
          <h2 id={`${_props.id}-title`}>{t('home.activityTitle')}</h2>
          <p>
            {t('home.activityRange', {
              range: range.value,
            })}
          </p>
          {_props.progress && <p role="status">{_props.progress}</p>}
        </div>
        <button
          type="button"
          class="glass-control grid size-8 shrink-0 place-items-center rounded-lg"
          aria-label={t('common.close')}
          onClick={_props.panel.close}
        >
          <Xmark className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div
        role="group"
        aria-label={t('home.activityChooseDay')}
        class="home-activity-grid home-activity-calendar"
        onKeyDown={_props.panel.moveDayFocus}
      >
        {_props.calendar.days.map(({ timestamp, count, level, complete }) => {
          if (timestamp > _props.calendar.today)
            return (
              <span
                class="home-activity-cell"
                data-level="upcoming"
                aria-hidden="true"
              />
            );
          const active = timestamp === day.value.timestamp;
          const events =
            complete || count
              ? `${complete ? '' : '≥'}${t('home.activityEventCount', {
                  count,
                })}`
              : _props.progress;
          const label = `${date.value.format(timestamp)} · ${events}`;
          return (
            <button
              type="button"
              class="home-activity-cell"
              data-level={!complete && !count ? 'pending' : level}
              data-day={timestamp}
              title={label}
              aria-label={label}
              aria-pressed={active}
              tabIndex={active ? 0 : -1}
              onFocus={() => _props.panel.selectDay(timestamp)}
              onClick={() => _props.panel.selectDay(timestamp)}
            />
          );
        })}
      </div>
      <section class="home-activity-day" aria-labelledby={`${_props.id}-day`}>
        <h3 id={`${_props.id}-day`} aria-live="polite">
          {isToday.value
            ? t('home.activityDayToday')
            : date.value.format(day.value.timestamp)}
          {(day.value.complete || day.value.count > 0) && (
            <span>
              {!day.value.complete && '≥'}
              {t('home.activityEventCount', {
                count: day.value.count,
              })}
            </span>
          )}
        </h3>
        {details.value?.entries.length ? (
          <ul class="home-activity-events">
            {details.value.entries.map((event) => {
              const href = _props.eventHref(event);
              const title =
                event.title ||
                (event.target &&
                  t('home.activityProject', {
                    id: event.target.projectId,
                  }));
              return (
                <li>
                  <time dateTime={new Date(event.time).toISOString()}>
                    {time.value.format(event.time)}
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
            {details.value?.complete
              ? t('home.activityEmptyDay')
              : _props.progress}
          </p>
        )}
      </section>
    </GlassDialog>
  );
};
