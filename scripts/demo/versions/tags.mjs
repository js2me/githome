export function findDemoTags(tags, query) {
  const search = query.get('search') ?? '';
  const fromStart = search.startsWith('^');
  const fromEnd = search.endsWith('$');
  const value = search.slice(fromStart ? 1 : 0, fromEnd ? -1 : undefined);
  const matches = tags.filter(({ name }) =>
    fromStart && fromEnd ? name === value
      : fromStart ? name.startsWith(value)
      : fromEnd ? name.endsWith(value)
      : name.includes(value),
  );
  const direction = query.get('sort') === 'asc' ? 1 : -1;
  if (query.get('order_by') === 'name') {
    return matches.sort((a, b) => direction * a.name.localeCompare(b.name));
  }
  return matches.sort((a, b) => direction * (Number(new Date(a.created_at ?? 0)) - Number(new Date(b.created_at ?? 0))));
}
