import { Show } from 'solid-js';
import { getLocale } from '@/shared/lib/i18n';

const units = [
  ['year', 31536000],
  ['month', 2592000],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
] as const;

function relativeTime(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const elapsed = (date.valueOf() - Date.now()) / 1000;
  const [unit, divisor] =
    units.find(([, amount]) => Math.abs(elapsed) >= amount) ??
    units[units.length - 1];
  const locale = getLocale();

  return {
    title: date.toLocaleString(locale),
    label: new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(
      Math.trunc(elapsed / divisor),
      unit,
    ),
  };
}

export const HistoryTime = (props: { value?: string | null }) => {
  return (
    <Show when={props.value ? relativeTime(props.value) : null}>
      {(time) => (
        <time dateTime={props.value ?? undefined} title={time().title}>
          {time().label}
        </time>
      )}
    </Show>
  );
};
