import type { TraceLine, TraceSection } from './parse';

export const traceSearch = (filter: string) => {
  const query = filter.trim();
  return query
    ? new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu')
    : null;
};

export const selectTraceLines = (
  lines: TraceLine[],
  search: RegExp | null,
  isCollapsed: (section: TraceSection) => boolean,
) => {
  if (search) {
    const matches = new Set<TraceLine>();
    const headings = new Set<TraceSection>();
    for (const line of lines) {
      if (!search.test(line.text)) continue;
      matches.add(line);
      for (
        let parent = line.parent;
        parent && !headings.has(parent);
        parent = parent.parent
      ) {
        headings.add(parent);
      }
    }
    return lines.filter(
      (line) =>
        matches.has(line) || (line.section && headings.has(line.section)),
    );
  }
  return lines.filter((line) => {
    for (let parent = line.parent; parent; parent = parent.parent) {
      if (isCollapsed(parent)) return false;
    }
    return true;
  });
};
