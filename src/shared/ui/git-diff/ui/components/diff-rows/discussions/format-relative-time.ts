import { getLocale, t } from '@/shared/lib/i18n';

export const formatRelativeTime = (value: string, alwaysRelative = false) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  const relativeTime = new Intl.RelativeTimeFormat(getLocale());
  const diffMinutes = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (diffMinutes < 1) return t('diff.justNow');
  if (diffMinutes < 60) return relativeTime.format(-diffMinutes, 'minute');

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return relativeTime.format(-diffHours, 'hour');

  const diffDays = Math.floor(diffHours / 24);
  if (alwaysRelative || diffDays < 7)
    return relativeTime.format(-diffDays, 'day');

  return date.toLocaleString(getLocale(), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};
