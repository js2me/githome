import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ReviewFileTreeState } from './tree';

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
});

afterEach(() => vi.unstubAllGlobals());

it('restores hidden groups only for the same review', () => {
  const review = new ReviewFileTreeState('review-1');
  review.toggleCategory('tests');
  review.toggleCategory('e2e');

  const reopened = new ReviewFileTreeState('review-1');
  expect([...reopened.hiddenCategories]).toEqual(['tests', 'e2e']);
  expect(new ReviewFileTreeState('review-2').hiddenCategories.size).toBe(0);

  reopened.toggleCategory('tests');
  reopened.toggleCategory('e2e');
  expect(new ReviewFileTreeState('review-1').hiddenCategories.size).toBe(0);
});

it('keeps visibility controls working when storage is unavailable', () => {
  vi.stubGlobal('localStorage', undefined);
  const review = new ReviewFileTreeState('review-1');
  review.toggleCategory('tests');
  expect(review.hiddenCategories.has('tests')).toBe(true);
});
