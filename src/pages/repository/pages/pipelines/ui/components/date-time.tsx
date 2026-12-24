import { createMemo } from 'solid-js';
import { getLocale } from '@/shared/lib/i18n';

const dateFormatOptions: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
};
export const DateTime = (props: { value: string }) => {
  const date = createMemo(() => new Date(props.value));
  return (
    <>
      {(() => {
        if (!Number.isFinite(date().getTime())) return <>{props.value}</>;
        return (
          <time
            dateTime={props.value}
            title={date().toLocaleString(getLocale())}
          >
            {date().toLocaleString(getLocale(), dateFormatOptions)}
          </time>
        );
      })()}
    </>
  );
};
