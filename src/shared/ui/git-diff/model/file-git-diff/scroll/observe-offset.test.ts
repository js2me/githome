import { expect, it } from 'vitest';
import { getRenderedBands, needsImmediateDiffRows } from './observe-offset';

const base = {
  previous: 1800,
  offset: 2200,
  viewportHeight: 800,
  bodyTop: 2200,
  bodyHeight: 2000,
  bands: [{ top: 0, bottom: 800 }],
};

it('lets buffered movement update asynchronously in either direction', () => {
  expect(needsImmediateDiffRows(base)).toBe(false);
  expect(needsImmediateDiffRows({ ...base, previous: 2800 })).toBe(false);
});

it('renders immediately when movement outruns the mounted rows', () => {
  expect(needsImmediateDiffRows({ ...base, offset: 2700 })).toBe(true);
  expect(
    needsImmediateDiffRows({
      ...base,
      previous: 3000,
      bands: [{ top: 310, bottom: 1500 }],
    }),
  ).toBe(true);
});

it('avoids flushing if the body does not contain the viewport center', () => {
  expect(needsImmediateDiffRows({ ...base, bodyTop: 2601, bands: [] })).toBe(
    false,
  );
  expect(needsImmediateDiffRows({ ...base, bodyHeight: 400, bands: [] })).toBe(
    false,
  );
  expect(
    needsImmediateDiffRows({ ...base, viewportHeight: 0, bands: [] }),
  ).toBe(false);
});

it('treats pinned rows as separate bands instead of covering the gap', () => {
  const bands = getRenderedBands(
    [
      { index: 4, start: 2280, end: 2300 },
      { index: 5, start: 2300, end: 2320 },
      { index: 37, start: 2940, end: 2960 },
    ],
    2200,
  );
  expect(bands).toEqual([
    { top: 80, bottom: 120 },
    { top: 740, bottom: 760 },
  ]);
  expect(needsImmediateDiffRows({ ...base, bands })).toBe(true);
});
