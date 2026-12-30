import type { Label } from '@/shared/api/gitlab/endpoints/projects/labels/contracts';
export const filters = [
  'active',
  'own',
  'inherited',
  'subscribed',
  'priority',
  'archived',
  'all',
] as const;
export type Filter = (typeof filters)[number];
export const batch = 40;
function match(item: Label, filter: Filter) {
  switch (filter) {
    case 'active':
      return !item.archived;
    case 'own':
      return item.own;
    case 'inherited':
      return !item.own;
    case 'subscribed':
      return item.subscribed;
    case 'priority':
      return item.priority !== null;
    case 'archived':
      return item.archived;
    case 'all':
      return true;
  }
}
export function searchLabels(list: Label[], filter: Filter, query: string) {
  const text = query.trim().toLowerCase();
  const rank = (item: Label) =>
    text && item.name.toLowerCase() === text ? 0 : 1;
  return list
    .filter(
      (item) =>
        match(item, filter) &&
        (!text ||
          item.name.toLowerCase().includes(text) ||
          item.description.toLowerCase().includes(text)),
    )
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        Number(a.archived) - Number(b.archived) ||
        (a.priority ?? Infinity) - (b.priority ?? Infinity) ||
        a.name.localeCompare(b.name) ||
        Number(b.own) - Number(a.own) ||
        a.id - b.id,
    );
}
