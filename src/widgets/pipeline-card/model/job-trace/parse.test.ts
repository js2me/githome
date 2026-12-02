import { describe, expect, it } from 'vitest';
import { parseJobTrace } from './parse';
import { selectTraceLines, traceSearch } from './select-lines';

const start = (name: string, text: string, flags = '') =>
  `\x1b[0Ksection_start:123:${name}${flags}\r\x1b[0K${text}\r\n`;
const end = (name: string, seconds = 125) =>
  `\x1b[0Ksection_end:${seconds}:${name}\r\x1b[0K\r\n`;

describe('parseJobTrace', () => {
  it('numbers visible lines and captures nested sections and elapsed seconds', () => {
    const lines = parseJobTrace(
      start('prepare', 'Preparing', '[collapsed=true]') +
        'Ready\n' +
        start('script', 'Run script') +
        '$ echo section_start:123:fake\n' +
        end('script') +
        end('prepare', 128) +
        'Job succeeded\n',
    );
    const [prepare, ready, script, command, result] = lines;
    expect(lines.map(({ number, text }) => [number, text])).toEqual([
      [1, 'Preparing'],
      [2, 'Ready'],
      [3, 'Run script'],
      [4, '$ echo section_start:123:fake'],
      [5, 'Job succeeded'],
    ]);
    expect(prepare.section).toMatchObject({ collapsed: true, duration: 5 });
    expect(ready.parent).toBe(prepare.section);
    expect(script.section).toMatchObject({
      parent: prepare.section,
      duration: 2,
    });
    expect(command).toMatchObject({ parent: script.section, tone: 'command' });
    expect(result).toMatchObject({ parent: undefined, tone: 'success' });
    expect(
      selectTraceLines(lines, null, (section) => section.collapsed),
    ).toEqual([prepare, result]);
    expect(
      selectTraceLines(lines, traceSearch('SECTION_START:123'), () => true),
    ).toEqual([prepare, script, command]);
  });

  it('supports incomplete and repeated sections without losing trailing text', () => {
    const lines = parseJobTrace(
      `${start('step', '')}${end('step')}${start('step', 'Second run')}partial`,
    );
    expect(lines.map(({ text }) => text)).toEqual([
      'step',
      'Second run',
      'partial',
    ]);
    expect(lines[0].section?.duration).toBe(2);
    expect(lines[1].section?.duration).toBeUndefined();
    expect(lines[0].section?.id).not.toBe(lines[1].section?.id);
  });

  it('preserves ANSI styles across lines and supports color resets, 256 colors and truecolor', () => {
    const [first, second] = parseJobTrace(
      '\x1b[1;31merror\r\ncontinued\x1b[0m plain \x1b[38;5;196;48:2::1:2:3mcolor',
    );
    expect(first).toMatchObject({
      text: 'error',
      spans: [{ from: 0, to: 5, style: { bold: true, color: '#ef686b' } }],
    });
    expect(second).toMatchObject({
      text: 'continued plain color',
      spans: [
        { from: 0, to: 9, style: { bold: true, color: '#ef686b' } },
        {
          from: 16,
          to: 21,
          style: { color: 'rgb(255, 0, 0)', backgroundColor: 'rgb(1, 2, 3)' },
        },
      ],
    });
  });

  it('linkifies URLs across ANSI boundaries and retains safe OSC hyperlink labels', () => {
    const line = parseJobTrace(
      '(<https://exa\x1b[32mmple.org/a(b)\x1b[0m>). ' +
        '\x1b]8;id=docs;https://example.org/docs\x1b\\guide\x1b]8;;\x07 ' +
        '\x1b]8;;javascript:alert(1)\x07bad\x1b]8;;\x07 <script>',
    )[0];
    expect(line.text).toBe('(<https://example.org/a(b)>). guide bad <script>');
    expect(
      line.links.map(({ from, to, href }) => [line.text.slice(from, to), href]),
    ).toEqual([
      ['https://example.org/a(b)', 'https://example.org/a(b)'],
      ['guide', 'https://example.org/docs'],
    ]);
  });

  it('treats search special characters literally', () => {
    const search = traceSearch(' [.foo+] ');
    expect(search?.test('hello [.FOO+]')).toBe(true);
    expect(search?.test('foo')).toBe(false);
  });
});
