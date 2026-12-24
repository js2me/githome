import type { JSX } from 'solid-js';
import { derived } from '@/shared/lib/solid/dom';
import type { TraceStyle } from '../../../model/job-trace/ansi';
import type { TraceLine } from '../../../model/job-trace/parse';

const cssFor = (style: TraceStyle): JSX.CSSProperties => ({
  color: style.color,
  'background-color': style.backgroundColor,
  'font-weight': style.bold ? 'bold' : undefined,
  'font-style': style.italic ? 'italic' : undefined,
  'text-decoration': style.underline ? 'underline' : undefined,
});
export function TraceLineContent(_props: {
  line: TraceLine;
  search: RegExp | null;
}) {
  const matches = derived(() =>
    _props.search
      ? Array.from(
          _props.line.text.matchAll(new RegExp(_props.search.source, 'giu')),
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
          !_props.line.spans.length &&
          !_props.line.links.length &&
          !matches.value.length
        )
          return _props.line.text;
        const edges = new Set([0, _props.line.text.length]);
        for (const range of [
          ..._props.line.spans,
          ..._props.line.links,
          ...matches.value,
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
          while (_props.line.spans[styleIndex]?.to <= from) styleIndex++;
          while (matches.value[matchIndex]?.to <= from) matchIndex++;
          const span = _props.line.spans[styleIndex];
          const match = matches.value[matchIndex];
          const link = _props.line.links[linkIndex];
          const label = _props.line.text.slice(from, to);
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
