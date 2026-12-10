import { expect, it } from 'vitest';
import { computeVSCodeAnchorScores } from './vscode';
import { computeVSCodeInlineSegments } from './vscode-inline';

it('highlights only the added parameter modifiers in the constructor', () => {
  const before = '  constructor(options: ModalStoreOptions = {}) {';
  const after =
    '  constructor(private readonly options: ModalStoreOptions = {}) {';
  expect(computeVSCodeInlineSegments(before, after, 'add', 0)).toEqual([
    { text: '  constructor(', highlight: null },
    { text: 'private readonly ', highlight: 'add' },
    { text: 'options: ModalStoreOptions = {}) {', highlight: null },
  ]);
  expect(computeVSCodeInlineSegments(before, after, 'delete', 0)).toEqual([
    { text: before, highlight: null },
  ]);
});

it('supplies alignment hints after inserted lines and ignores punctuation', () => {
  const before = ['start();', 'close(before);', '};'];
  const after = ['start();', 'insert();', 'close(after);', '};'];
  const scores = computeVSCodeAnchorScores(before, after, 0);
  expect(scores?.[0]).toBeGreaterThan(0);
  expect(scores?.[6]).toBeGreaterThan(0);
  expect(scores?.[11]).toBe(0);
});
