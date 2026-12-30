import { expect, it } from 'vitest';
import { ConflictDraft, firstConflict } from './draft';

const block = '<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> main\n';
const file = (path: string, content: string) => ({
  ourPath: path,
  theirPath: path,
  content,
});
it('resolves one conflict at a time, preserves context and allows undo across files', () => {
  const draft = new ConflictDraft([
    file('a', `before\n${block}middle\n${block}`.replaceAll('\n', '\r\n')),
    file('b', block),
  ]);
  expect(draft.pending).toBe(2);
  expect(draft.block?.line).toBe(2);
  draft.resolve('upper');
  expect(draft.active.text).toBe(`before\nours\nmiddle\n${block}`);
  expect(draft.block?.line).toBe(4);
  draft.resolve('both');
  expect(draft.active.text).toBe('before\nours\nmiddle\nours\ntheirs\n');
  draft.select(1);
  draft.resolve('lower');
  expect(draft.active.text).toBe('theirs\n');
  expect(draft.pending).toBe(0);
  draft.select(0);
  draft.undo();
  expect(draft.pending).toBe(1);
  expect(draft.active.text).toBe(`before\nours\nmiddle\n${block}`);
  draft.edit('manual edit');
  draft.undo();
  expect(draft.active.text).toBe('manual edit');
});
it('keeps malformed, nested, and diff3 markers for manual resolution', () => {
  for (const text of [
    block.replace('=======', '========'),
    block.replace('ours', '||||||| base\nancestor'),
    block.replace('ours', block),
    block.slice(0, 26),
  ]) {
    expect(firstConflict(text)).toBeNull();
    const draft = new ConflictDraft([file('a', text)]);
    draft.resolve('both');
    expect(draft.active.text).toBe(text);
    expect(draft.pending).toBe(1);
  }
});
