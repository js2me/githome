import { expect, it } from 'vitest';
import { commentPosition } from './position';

const refs = { base_sha: 'base', head_sha: 'head', start_sha: 'start' };
const image = { width: 100, height: 60, x: 0, y: 14 };
const input = {
  body: 'Look here',
  oldPath: 'old.png',
  newPath: 'new.png',
  oldLine: null,
  newLine: null,
  image,
};

it('serializes image discussions without line fields or local editor state', async () => {
  const selection = { ...image, revision: 'private editor metadata' };
  expect(await commentPosition(refs, { ...input, image: selection })).toEqual({
    position_type: 'image',
    ...refs,
    old_path: input.oldPath,
    new_path: input.newPath,
    ...image,
  });
});

it.each([
  { oldLine: 1 },
  { newLine: 2 },
  { newPath: '' },
  { image: { ...image, x: 2.5 } },
  { image: { ...image, x: 101 } },
  { image: { ...image, height: 0 } },
])('rejects mixed or invalid image coordinates %o', async (malformed) => {
  await expect(
    commentPosition(refs, { ...input, ...malformed }),
  ).rejects.toMatchObject({ key: 'diff.imagePointInvalid' });
});

it('keeps file and line positions distinct', async () => {
  const text = { ...input, image: undefined };
  expect(await commentPosition(refs, text)).toMatchObject({
    position_type: 'file',
  });
  expect(await commentPosition(refs, { ...text, newLine: 8 })).toMatchObject({
    position_type: 'text',
    new_line: 8,
  });
});
