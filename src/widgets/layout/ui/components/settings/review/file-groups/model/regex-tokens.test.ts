import { expect, it } from 'vitest';
import { tokenizeRegex } from './regex-tokens';

it('distinguishes regex groups, escapes, classes and operators from literals', () => {
  const source = String.raw`^(?:src\/|[^\]]{2,}?)\.ts$`;
  const tokens = tokenizeRegex(source);
  expect(tokens.map(({ text, type }) => [text, type])).toEqual([
    ['^', 'operator'],
    ['(?:', 'group'],
    ['src', 'text'],
    [String.raw`\/`, 'escape'],
    ['|', 'operator'],
    [String.raw`[^\]]`, 'class'],
    ['{2,}?', 'operator'],
    [')', 'group'],
    [String.raw`\.`, 'escape'],
    ['ts', 'text'],
    ['$', 'operator'],
  ]);
  expect(tokens.map(({ text }) => text).join('')).toBe(source);
});

it('keeps incomplete patterns, spaces and newlines as typed', () => {
  const source = '  [a-z\n(?<name>\\d+\n\\';
  const tokens = tokenizeRegex(source);
  expect(tokens.map(({ text }) => text).join('')).toBe(source);
  expect(tokens).toContainEqual({ offset: 2, text: '[a-z', type: 'class' });
  expect(tokens.at(-1)).toEqual({
    offset: source.length - 1,
    text: '\\',
    type: 'escape',
  });
});
