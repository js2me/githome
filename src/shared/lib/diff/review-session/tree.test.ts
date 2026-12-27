import { reaction, runInAction } from '@xmob/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const storageKey = 'githome:changes-file-tree:hidden-categories';

beforeEach(() => {
  vi.resetModules();
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
});

afterEach(() => vi.unstubAllGlobals());

it('shares visibility across open and new reviews, while folders stay independent', async () => {
  const { ReviewFileTreeState } = await import('./tree');
  const first = new ReviewFileTreeState();
  const second = new ReviewFileTreeState();
  const seen = vi.fn();
  const stop = reaction(() => second.hiddenCategories.has('tests'), seen);

  first.toggleCategory('tests');
  first.toggleCategory('docs');
  runInAction(() => first.collapsedPaths.add('src'));
  expect([...second.hiddenCategories]).toEqual(['tests', 'docs']);
  expect(second.collapsedPaths.has('src')).toBe(false);
  expect([...new ReviewFileTreeState().hiddenCategories]).toEqual([
    'tests',
    'docs',
  ]);

  second.toggleCategory('tests');
  expect(first.hiddenCategories.has('tests')).toBe(false);
  expect(seen.mock.calls.map(([hidden]) => hidden)).toEqual([true, false]);
  stop();
});

it('restores both hidden and visible settings after a fresh app load', async () => {
  const { ReviewFileTreeState } = await import('./tree');
  new ReviewFileTreeState().toggleCategory('tests');
  expect(localStorage.getItem(storageKey)).toBe('["tests"]');

  vi.resetModules();
  const reopened = new (await import('./tree')).ReviewFileTreeState();
  expect([...reopened.hiddenCategories]).toEqual(['tests']);
  reopened.toggleCategory('tests');
  expect(localStorage.getItem(storageKey)).toBe('[]');

  vi.resetModules();
  expect(
    new (await import('./tree')).ReviewFileTreeState().hiddenCategories.size,
  ).toBe(0);
});

it('updates existing reviews when another window changes the preference', async () => {
  const events = new EventTarget();
  vi.stubGlobal('addEventListener', events.addEventListener.bind(events));
  const { ReviewFileTreeState } = await import('./tree');
  const review = new ReviewFileTreeState();
  localStorage.setItem(storageKey, '["e2e","unknown"]');
  events.dispatchEvent(
    Object.assign(new Event('storage'), { key: storageKey }),
  );
  expect([...review.hiddenCategories]).toEqual(['e2e']);
});

it('shares visibility in memory when storage is unavailable', async () => {
  vi.stubGlobal('localStorage', undefined);
  const { ReviewFileTreeState } = await import('./tree');
  const first = new ReviewFileTreeState();
  first.toggleCategory('tests');
  expect(new ReviewFileTreeState().hiddenCategories.has('tests')).toBe(true);
  first.toggleCategory('tests');
  expect(first.hiddenCategories.size).toBe(0);
});

it('restores hidden custom groups with their stable IDs', async () => {
  const { ReviewFileTreeState } = await import('./tree');
  new ReviewFileTreeState().toggleCategory('custom:api');

  vi.resetModules();
  const reopened = new (await import('./tree')).ReviewFileTreeState();
  expect(reopened.hiddenCategories.has('custom:api')).toBe(true);
});
