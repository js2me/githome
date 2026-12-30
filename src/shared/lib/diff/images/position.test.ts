import { expect, it } from 'vitest';
import { imageAnchor, imagePointFromClient, validImagePoint } from './position';

const image = { width: 1200, height: 600 };
const change = {
  old_path: 'old.png',
  new_path: 'new.png',
  deleted_file: false,
};
const refs = { head: 'HEAD', base: 'BASE', start: 'START' };
const position = {
  position_type: 'image',
  head_sha: refs.head,
  base_sha: refs.base,
  start_sha: refs.start,
  old_path: change.old_path,
  new_path: change.new_path,
  x: 120,
  y: 144,
  ...image,
};

it('uses image bounds, including fractional scroll offsets and zoom', () => {
  const box = { left: -10.25, top: 15.75, width: 300, height: 150 };
  const point = imagePointFromClient(image, box, {
    clientX: 64.75,
    clientY: 90.75,
  });
  expect(point).toEqual({ ...image, x: 300, y: 300 });
  expect(
    imagePointFromClient(
      image,
      { ...box, width: 0 },
      { clientX: 30, clientY: 30 },
    ),
  ).toBeUndefined();
  expect(
    imagePointFromClient(image, box, { clientX: 64, clientY: 15.7 }),
  ).toBeUndefined();
  expect(
    imagePointFromClient(image, box, { clientX: 290, clientY: 150 }),
  ).toBeUndefined();
});

it('supports edge coordinates and fractional positions returned by GitLab', () => {
  expect(validImagePoint({ ...image, x: 0, y: 0 })).toBe(true);
  expect(validImagePoint({ ...image, x: 1200, y: 600 })).toBe(true);
  expect(imageAnchor({ ...position, x: 0.125 }, change, refs, image)).toEqual({
    ...image,
    x: 0.125,
    y: 144,
  });
});

it.each([
  { position_type: 'file' },
  { new_path: 'other.png' },
  { old_path: 'else.png' },
  { new_path: null },
  { head_sha: 'other' },
  { start_sha: 'other' },
  { base_sha: 'other' },
  { width: 1199 },
  { height: 601 },
  { x: -0.001 },
  { x: 1201 },
  { y: 601 },
  { x: Number.NaN },
  { y: Number.POSITIVE_INFINITY },
  { y: null },
])(
  'does not move a stale or invalid position onto the new image %o',
  (fields) => {
    expect(
      imageAnchor({ ...position, ...fields }, change, refs, image),
    ).toBeUndefined();
  },
);

it('does not infer a target from the old image or from incomplete refs', () => {
  expect(
    imageAnchor(position, { ...change, deleted_file: true }, refs, image),
  ).toBeUndefined();
  expect(imageAnchor(position, change, refs)).toBeUndefined();
  expect(
    imageAnchor(position, change, { ...refs, start: undefined }, image),
  ).toBeUndefined();
});
