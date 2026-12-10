import { expect, it } from 'vitest';
import {
  computeWordDiffSegments,
  tokenizeDiffWords,
} from '../compute-word-diff';

it('treats Cyrillic words and combining characters as complete tokens', () => {
  const oldText = '/** Описание старого микрофронтенда. */';
  const newText = '/** Описание нового микрофронтенда. */';

  expect(computeWordDiffSegments(oldText, newText, 'delete')).toEqual([
    { text: '/** Описание ', highlight: null },
    { text: 'старого', highlight: 'del' },
    { text: ' микрофронтенда. */', highlight: null },
  ]);
  expect(computeWordDiffSegments(oldText, newText, 'add')).toEqual([
    { text: '/** Описание ', highlight: null },
    { text: 'нового', highlight: 'add' },
    { text: ' микрофронтенда. */', highlight: null },
  ]);
  expect(tokenizeDiffWords('const cafe\u0301 = $счётчик_2;')).toEqual([
    'const',
    ' ',
    'cafe\u0301',
    ' ',
    '=',
    ' ',
    '$счётчик_2',
    ';',
  ]);
});

it('keeps the closing delimiter outside an inserted argument', () => {
  const oldText = '    const modal = new ModalBase(this, params);';
  const newText =
    '    const modal = new ModalBase(this, params, () => signal);';

  expect(computeWordDiffSegments(oldText, newText, 'add')).toEqual([
    { text: '    const modal = new ModalBase(this, params', highlight: null },
    { text: ', () => signal', highlight: 'add' },
    { text: ');', highlight: null },
  ]);
  expect(computeWordDiffSegments(oldText, newText, 'delete')).toEqual([
    { text: oldText, highlight: null },
  ]);
});

it('preserves exact text and a shared alignment on both sides', () => {
  const oldText = '\tred  blue; 🐿️';
  const newText = '  blue red; 🐿️';
  const before = computeWordDiffSegments(oldText, newText, 'delete');
  const after = computeWordDiffSegments(oldText, newText, 'add');
  const join = (parts: typeof before) => parts.map(({ text }) => text).join('');
  const shared = (parts: typeof before) =>
    join(parts.filter(({ highlight }) => highlight === null));

  expect(join(before)).toBe(oldText);
  expect(join(after)).toBe(newText);
  expect(shared(before)).toBe(shared(after));
});
