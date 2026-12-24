import type { JSX } from 'solid-js';
import { createMemo } from 'solid-js';
import type { TraceStyle } from '../../../model/job-trace/ansi';
import type { TraceLine } from '../../../model/job-trace/parse';

const cssFor = (style: TraceStyle): JSX.CSSProperties => ({
  color: style.color,
  'background-color': style.backgroundColor,
  'font-weight': style.bold ? 'bold' : undefined,
  'font-style': style.italic ? 'italic' : undefined,
  'text-decoration': style.underline ? 'underline' : undefined,
});
export function TraceLineContent(props: {
  line: TraceLine;
  search: RegExp | null;
}) {
  const matches = createMemo(() =>
    props.search
      ? Array.from(
          props.line.text.matchAll(new RegExp(props.search.source, 'giu')),
          (match) => ({
            from: match.index,
            to: match.index + match[0].length,
          }),
        )
      : [],
  );
  return (
    <>
      {(() => {
        if (
          !props.line.spans.length &&
          !props.line.links.length &&
          !matches().length
        )
          return props.line.text;
        const edges = new Set([0, props.line.text.length]);
        for (const range of [
          ...props.line.spans,
          ...props.line.links,
          ...matches(),
        ]) {
          edges.add(range.from);
          edges.add(range.to);
        }
        const points = [...edges].sort((a, b) => a - b);
        const content: JSX.Element[] = [];
        let styleIndex = 0;
        let matchIndex = 0;
        let linkIndex = 0;
        let linkContent: JSX.Element[] = [];
        for (let index = 0; index + 1 < points.length; index++) {
          const from = points[index];
          const to = points[index + 1];
          while (props.line.spans[styleIndex]?.to <= from) styleIndex++;
          while (matches()[matchIndex]?.to <= from) matchIndex++;
          const span = props.line.spans[styleIndex];
          const match = matches()[matchIndex];
          const link = props.line.links[linkIndex];
          const label = props.line.text.slice(from, to);
          let part: JSX.Element = label;
          if (match && match.from <= from) {
            part = <mark>{part}</mark>;
          }
          if (span && span.from <= from) {
            part = <span style={cssFor(span.style)}>{part}</span>;
          }
          if (link && link.from <= from) {
            linkContent.push(part);
            if (to === link.to) {
              content.push(
                <a href={link.href} target="_blank" rel="noopener noreferrer">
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
      })()}
    </>
  );
}
