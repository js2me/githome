import { expect, it } from 'vitest';
import { reviewCommands } from './commands';

const original = {
  id: 1,
  author_id: 2,
  merge_request_id: 45,
  note: 'See /help\n/assign @private\r\n/close\n/assign @reviewer',
};
it('lists only possible quick action names from all comments and the summary', () => {
  expect(
    reviewCommands({
      type: 'publishAll',
      originals: [original],
      summary: '  /approve\n/close\n/target_branch dev',
    }),
  ).toEqual(['/assign', '/close', '/approve', '/target_branch']);
});
it('does not treat an indented code example or path as a command', () => {
  expect(
    reviewCommands({
      type: 'publish',
      original: { ...original, note: '    /approve\n/src/code.ts' },
    }),
  ).toEqual([]);
});
it('ignores commands on discard and delete', () => {
  expect(reviewCommands({ type: 'delete', original })).toEqual([]);
  expect(reviewCommands({ type: 'discard' })).toEqual([]);
});
