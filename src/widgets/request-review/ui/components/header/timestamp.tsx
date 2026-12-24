import { createMemo } from 'solid-js';
import { getLocale } from '@/shared/lib/i18n';

const shortDateOptions: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
};
const fullDateOptions: Intl.DateTimeFormatOptions = {
  dateStyle: 'long',
  timeStyle: 'short',
};
export const Timestamp = function Timestamp(props: { value: string }) {
  const date = createMemo(() => new Date(props.value));
  return (
    <>
      {(() => {
        if (Number.isNaN(date().getTime())) return <>{props.value}</>;
        return (
          <time
            dateTime={props.value}
            title={date().toLocaleString(getLocale(), fullDateOptions)}
          >
            {date().toLocaleString(getLocale(), shortDateOptions)}
          </time>
        );
      })()}
    </>
  );
};
