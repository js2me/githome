import type { Badge } from '@/shared/api/gitlab/endpoints/projects/badges/contracts';
import { address } from '@/shared/api/gitlab/endpoints/projects/badges/urls';
import { t } from '@/shared/lib/i18n';

export const filters = ['all', 'own', 'inherited'] as const;
export type Filter = (typeof filters)[number];
export function badgeName(item: Pick<Badge, 'id' | 'name'>) {
  return item.name || t('badges.unnamed', { id: item.id });
}
export function hosts(item: Badge) {
  if (!item.fields) return [];
  return [
    ...new Set(
      [item.fields.image, item.fields.link]
        .map((value) => address(value)?.host)
        .filter(Boolean),
    ),
  ];
}
export function searchBadges(items: Badge[], filter: Filter, query: string) {
  const text = query.trim().toLowerCase();
  return items.filter(
    (item) =>
      (filter === 'all' || item.own === (filter === 'own')) &&
      [badgeName(item), ...hosts(item)].some((value) =>
        value?.toLowerCase().includes(text),
      ),
  );
}
