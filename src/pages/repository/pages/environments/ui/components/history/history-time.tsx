import { getLocale } from '@/shared/lib/i18n';
export const HistoryTime = (props: { value?: string | null }) => {
  return (
    <>
      {(() => {
        if (!props.value) return null;
        const date = new Date(props.value);
        if (!Number.isFinite(date.getTime())) return null;
        const elapsed = (date.valueOf() - Date.now()) / 1000;
        const units = [
          ['year', 31536000],
          ['month', 2592000],
          ['day', 86400],
          ['hour', 3600],
          ['minute', 60],
          ['second', 1],
        ] as const;
        const [unit, divisor] =
          units.find(([, amount]) => Math.abs(elapsed) >= amount) ??
          units[units.length - 1];
        const locale = getLocale();
        return (
          <time dateTime={props.value} title={date.toLocaleString(locale)}>
            {new Intl.RelativeTimeFormat(locale, {
              numeric: 'auto',
            }).format(Math.trunc(elapsed / divisor), unit)}
          </time>
        );
      })()}
    </>
  );
};
