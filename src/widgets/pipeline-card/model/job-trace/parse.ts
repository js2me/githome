import { applySgr, type TraceStyle } from './ansi';
import { findTraceLinks, type TraceLink, webHref } from './links';

interface TraceSpan {
  from: number;
  to: number;
  style: TraceStyle;
}

export interface TraceSection {
  id: string;
  name: string;
  collapsed: boolean;
  duration?: number;
  parent?: TraceSection;
}

export interface TraceLine {
  number: number;
  text: string;
  spans: TraceSpan[];
  links: TraceLink[];
  parent?: TraceSection;
  section?: TraceSection;
  tone?: 'command' | 'success' | 'warning' | 'error';
}

const marker =
  // biome-ignore lint/suspicious/noControlCharactersInRegex: GitLab Runner delimits markers with carriage return and clear-line escapes.
  /^(?:\x1b\[0K)?section_(start|end):(\d+):([\w.-]+)(?:\[([^\]\r\n]*)\])?\r(?:\x1b\[0K)?/;
const terminal =
  // biome-ignore lint/suspicious/noControlCharactersInRegex: Parse OSC hyperlinks and CSI terminal controls without rendering raw escape codes.
  /\x1b\]([^\x07\x1b]*)(?:\x07|\x1b\\)|\x1b\[([0-?]*)[ -/]*([@-~])/g;
// biome-ignore lint/suspicious/noControlCharactersInRegex: Ignore non-printable controls left outside complete escape sequences, but preserve tabs.
const controls = /[\x00-\x08\x0b-\x1f\x7f]/g;

const lineTone = (text: string): TraceLine['tone'] => {
  if (/^\s*\$ /.test(text)) return 'command';
  if (/^\s*(?:⚠|(?:warning|warn)\b)/i.test(text)) return 'warning';
  if (/^\s*(?:❌|(?:error|fatal|failure|failed)\b|job failed\b)/i.test(text))
    return 'error';
  if (/^\s*(?:✅|job succeeded\b)/i.test(text)) return 'success';
};

interface OpenSection {
  start: number;
  section: TraceSection;
}

const closeSection = (sections: OpenSection[], name: string, end: number) => {
  const position = sections.findLastIndex(
    ({ section }) => section.name === name,
  );
  if (position === -1) return;
  const { start, section } = sections[position];
  if (
    Number.isSafeInteger(end) &&
    Number.isSafeInteger(start) &&
    end >= start
  ) {
    section.duration = end - start;
  }
  sections.length = position;
};

export const parseJobTrace = (trace: string): TraceLine[] => {
  const lines: TraceLine[] = [];
  const sections: OpenSection[] = [];
  let style: TraceStyle = {};
  let href: string | undefined;
  const rawLines = trace.split('\n');
  if (rawLines.at(-1) === '') rawLines.pop();

  const pushLine = (raw: string, section?: TraceSection) => {
    let text = '';
    const spans: TraceSpan[] = [];
    const explicit: TraceLink[] = [];
    const append = (value: string) => {
      const clean = value.replace(controls, '');
      if (!clean) return;
      const from = text.length;
      text += clean;
      const to = text.length;
      if (Object.keys(style).length) spans.push({ from, to, style });
      if (href) {
        const previous = explicit.at(-1);
        if (previous?.to === from && previous.href === href) previous.to = to;
        else explicit.push({ from, to, href });
      }
    };

    let cursor = 0;
    for (const token of raw.matchAll(terminal)) {
      append(raw.slice(cursor, token.index));
      cursor = token.index + token[0].length;
      const [, osc, parameters, command] = token;
      if (command === 'm') style = applySgr(style, parameters);
      else if (osc?.startsWith('8;')) {
        href = webHref(osc.match(/^8;[^;]*;(.*)$/)?.[1] ?? '');
      }
    }
    append(raw.slice(cursor));
    lines.push({
      number: lines.length + 1,
      text: text || section?.name || '',
      spans,
      links: findTraceLinks(text, explicit),
      parent: section ? section.parent : sections.at(-1)?.section,
      section,
      tone: lineTone(text),
    });
  };

  for (let raw of rawLines) {
    let section: TraceSection | undefined;
    let consumedMarker = false;
    for (let match = raw.match(marker); match; match = raw.match(marker)) {
      consumedMarker = true;
      const [, kind, timestamp, name, flags] = match;
      const time = Number(timestamp);
      raw = raw.slice(match[0].length);
      if (kind === 'start') {
        if (section) pushLine('', section);
        section = {
          id: `${name}:${timestamp}:${lines.length + 1}`,
          name,
          collapsed:
            flags
              ?.split(',')
              .some((flag) => flag.trim() === 'collapsed=true') ?? false,
          parent: sections.at(-1)?.section,
        };
        sections.push({ section, start: time });
      } else {
        if (section) {
          pushLine('', section);
          section = undefined;
        }
        closeSection(sections, name, time);
      }
    }
    raw = raw.replace(/\r$/, '');
    if (raw || section || !consumedMarker) {
      for (const [index, part] of raw.split('\r').entries()) {
        pushLine(part, index === 0 ? section : undefined);
      }
    }
  }
  return lines;
};
