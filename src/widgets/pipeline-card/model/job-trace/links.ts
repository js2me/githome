export interface TraceLink {
  from: number;
  to: number;
  href: string;
}

export const webHref = (value: string) => {
  if (!/^https?:\/\//i.test(value) || /\s/.test(value)) return undefined;
  try {
    return new URL(value).href;
  } catch {
    return undefined;
  }
};

const trimUrl = (value: string) => {
  const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  const counts = new Map<string, number>();
  for (const char of value) counts.set(char, (counts.get(char) ?? 0) + 1);
  let end = value.length;
  while (end > 0) {
    const last = value[end - 1];
    const open = pairs[last];
    const count = counts.get(last) ?? 0;
    if (!/[.,;:!?]/.test(last) && !(open && count > (counts.get(open) ?? 0)))
      break;
    counts.set(last, count - 1);
    end--;
  }
  return value.slice(0, end);
};

export const findTraceLinks = (
  line: string,
  explicit: TraceLink[],
): TraceLink[] => {
  const links: TraceLink[] = [];
  let offset = 0;
  for (const link of [
    ...explicit,
    { from: line.length, to: line.length, href: '' },
  ]) {
    if (offset < link.from) {
      const plain = line.slice(offset, link.from);
      for (const match of plain.matchAll(/https?:\/\/[^\s<>"'`]+/gi)) {
        const label = trimUrl(match[0]);
        const href = webHref(label);
        if (href)
          links.push({
            from: offset + match.index,
            to: offset + match.index + label.length,
            href,
          });
      }
    }
    if (link.href) links.push(link);
    offset = link.to;
  }
  return links;
};
