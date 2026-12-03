import type { CSSProperties, ReactNode } from 'react';
import type { TraceStyle } from '../../../model/job-trace/ansi';
import type { TraceLine } from '../../../model/job-trace/parse';

const cssFor = (style: TraceStyle): CSSProperties => ({
  color: style.color,
  backgroundColor: style.backgroundColor,
  fontWeight: style.bold ? 'bold' : undefined,
  fontStyle: style.italic ? 'italic' : undefined,
  textDecoration: style.underline ? 'underline' : undefined,
});

export function TraceLineContent({
  line,
  search,
}: {
  line: TraceLine;
  search: RegExp | null;
}) {
  const { text, spans, links } = line;
  const matches = search
    ? Array.from(text.matchAll(new RegExp(search.source, 'giu')), (match) => ({
        from: match.index,
        to: match.index + match[0].length,
      }))
    : [];
  if (!spans.length && !links.length && !matches.length) return text;

  const edges = new Set([0, text.length]);
  for (const range of [...spans, ...links, ...matches]) {
    edges.add(range.from);
    edges.add(range.to);
  }
  const points = [...edges].sort((a, b) => a - b);
  const content: ReactNode[] = [];
  let styleIndex = 0;
  let matchIndex = 0;
  let linkIndex = 0;
  let linkContent: ReactNode[] = [];

  for (let index = 0; index + 1 < points.length; index++) {
    const from = points[index];
    const to = points[index + 1];
    while (spans[styleIndex]?.to <= from) styleIndex++;
    while (matches[matchIndex]?.to <= from) matchIndex++;
    const span = spans[styleIndex];
    const match = matches[matchIndex];
    const link = links[linkIndex];
    const label = text.slice(from, to);
    let part: ReactNode = label;
    if (match && match.from <= from) {
      part = <mark key={from}>{part}</mark>;
    }
    if (span && span.from <= from) {
      part = (
        <span key={from} style={cssFor(span.style)}>
          {part}
        </span>
      );
    }

    if (link && link.from <= from) {
      linkContent.push(part);
      if (to === link.to) {
        content.push(
          <a
            key={link.from}
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            {linkContent}
          </a>,
        );
        linkContent = [];
        linkIndex++;
      }
    } else {
      content.push(part);
    }
  }

  return content;
}
