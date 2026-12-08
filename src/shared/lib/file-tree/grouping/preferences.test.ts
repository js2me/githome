import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buildGroupedChangesTree } from '../build-changes-tree';

const storageKey = 'githome:changes-file-tree:groups';

beforeEach(() => {
  vi.resetModules();
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
});

afterEach(() => vi.unstubAllGlobals());

it('combines custom expressions with OR, before the built-in matcher', async () => {
  const { getReviewFileGroupLabel, reviewFileGroups } = await import(
    './preferences'
  );
  reviewFileGroups.save('API', ['^src/api/', '\\.graphql$']);
  const [custom] = reviewFileGroups.items.slice(-1);
  if (typeof custom === 'string') throw new Error('Expected a custom group');

  const changes = ['README.md', 'src/api/client.test.ts', 'schema.graphql'].map(
    (path) => ({
      old_path: path,
      new_path: path,
      diff: '',
      new_file: false,
      renamed_file: false,
      deleted_file: false,
    }),
  );

  reviewFileGroups.move(custom.id, -1);
  reviewFileGroups.move(custom.id, -1);
  reviewFileGroups.move(custom.id, -1);
  expect(
    buildGroupedChangesTree(changes, reviewFileGroups.grouping),
  ).toMatchObject([
    { category: custom.id, fileCount: 2 },
    { category: 'docs', fileCount: 1 },
  ]);

  reviewFileGroups.save('Schema', ['\\.graphql$'], custom.id);
  expect(getReviewFileGroupLabel(custom.id)).toBe('Schema');
  expect(reviewFileGroups.grouping.classify('src/api/client.test.ts')).toBe(
    'tests',
  );

  reviewFileGroups.remove(custom.id);
  expect(reviewFileGroups.grouping.classify('schema.graphql')).toBe(
    'implementation',
  );
});

it('saves group order and gives the first matching custom group priority', async () => {
  const { reviewFileGroups } = await import('./preferences');
  reviewFileGroups.move('tests', -1);
  reviewFileGroups.save('First', ['^src/']);
  reviewFileGroups.save('Second', ['\\.ts$']);
  const [first, second] = reviewFileGroups.items.slice(-2);
  if (typeof first === 'string' || typeof second === 'string')
    throw new Error('Expected custom groups');

  expect(reviewFileGroups.grouping.classify('src/index.ts')).toBe(first.id);
  reviewFileGroups.move(second.id, -1);
  expect(reviewFileGroups.grouping.classify('src/index.ts')).toBe(second.id);

  vi.resetModules();
  const reopened = (await import('./preferences')).reviewFileGroups;
  expect(reopened.grouping.order.slice(0, 2)).toEqual([
    'tests',
    'implementation',
  ]);
  expect(reopened.grouping.order.slice(-2)).toEqual([second.id, first.id]);
  expect(reopened.grouping.classify('src/index.ts')).toBe(second.id);
});

it('rejects invalid patterns without dropping the preset', async () => {
  localStorage.setItem(
    storageKey,
    JSON.stringify([
      'docs',
      'docs',
      { id: 'custom:invalid', name: 'Invalid', patterns: ['['] },
    ]),
  );
  const { reviewFileGroups } = await import('./preferences');
  reviewFileGroups.save('Invalid', ['[']);
  reviewFileGroups.save('Empty', ['   ']);

  expect(reviewFileGroups.grouping.order).toHaveLength(9);
  expect(reviewFileGroups.grouping.order[0]).toBe('docs');
  expect(reviewFileGroups.grouping.classify('tests/help.md')).toBe('docs');
  expect(reviewFileGroups.grouping.classify('docs/example.spec.ts')).toBe(
    'tests',
  );
  expect(reviewFileGroups.grouping.classify('docs/logo.svg')).toBe('docs');
});
