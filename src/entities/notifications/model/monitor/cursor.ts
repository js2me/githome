export interface Cursor {
  time: number;
  highest: number;
}

// Older resources might never have been in the first page of the baseline.
export function createdSince(
  created: string | undefined,
  cursor: Cursor,
  id: number,
) {
  const at = Date.parse(created ?? '');
  // The HTTP Date cursor is only precise to a second. A new ID can share it.
  return Number.isFinite(at) && at !== cursor.time
    ? at > cursor.time
    : id > cursor.highest;
}

// Keep active items plus a bounded history for reopened MRs and pipeline retries.
export function trimHistory<T extends { updated?: string }>(
  items: Record<number, T>,
  finished: (item: T) => boolean,
) {
  const ids = Object.keys(items)
    .map(Number)
    .filter((id) => finished(items[id]));
  if (ids.length <= 200) return;
  ids.sort((a, b) =>
    (items[b].updated ?? '').localeCompare(items[a].updated ?? ''),
  );
  for (const id of ids.slice(200)) delete items[id];
}
