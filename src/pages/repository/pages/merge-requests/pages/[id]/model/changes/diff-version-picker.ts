import type { GitLabMergeRequestVersionDC } from '@/shared/api/gitlab';
import { getLocale, t } from '@/shared/lib/i18n';

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString(getLocale(), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const getVersionLabel = (
  version: GitLabMergeRequestVersionDC,
  index: number,
  total: number,
) => {
  if (index === 0) {
    return t('review.latestVersion');
  }

  const pushNumber = total - index;
  return t('review.pushOn', {
    v1: pushNumber,
    v2: formatDate(version.created_at),
  });
};
