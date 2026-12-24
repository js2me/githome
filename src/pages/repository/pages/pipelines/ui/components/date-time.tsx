import { getLocale } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';

const dateFormatOptions: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
};
export const DateTime = (_props: { value: string }) => {
  const date = derived(() => new Date(_props.value));
  return (
    <>
      {(() => {
        if (!Number.isFinite(date.value.getTime())) return <>{_props.value}</>;
        return (
          <time
            dateTime={_props.value}
            title={date.value.toLocaleString(getLocale())}
          >
            {date.value.toLocaleString(getLocale(), dateFormatOptions)}
          </time>
        );
      })()}
    </>
  );
};
