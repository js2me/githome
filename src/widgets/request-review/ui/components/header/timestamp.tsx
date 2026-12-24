import { getLocale } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';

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
export const Timestamp = function Timestamp(_props: { value: string }) {
  const date = derived(() => new Date(_props.value));
  return (
    <>
      {(() => {
        if (Number.isNaN(date.value.getTime())) return <>{_props.value}</>;
        return (
          <time
            dateTime={_props.value}
            title={date.value.toLocaleString(getLocale(), fullDateOptions)}
          >
            {date.value.toLocaleString(getLocale(), shortDateOptions)}
          </time>
        );
      })()}
    </>
  );
};
