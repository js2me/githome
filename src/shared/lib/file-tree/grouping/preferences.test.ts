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
  if (typeof custom === 'string' || !('name' in custom))
    throw new Error('Expected a custom group');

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
  if (
    typeof first === 'string' ||
    !('name' in first) ||
    typeof second === 'string' ||
    !('name' in second)
  )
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

it('persists an edited preset and restores the original rules after reset', async () => {
  const { reviewFileGroups } = await import('./preferences');
  reviewFileGroups.savePreset('tests', ['\\.feature$']);
  expect(reviewFileGroups.grouping.classify('checkout.feature')).toBe('tests');
  expect(reviewFileGroups.grouping.classify('checkout.spec.ts')).not.toBe(
    'tests',
  );

  reviewFileGroups.savePreset('tests', ['[']);
  vi.resetModules();
  const reopened = (await import('./preferences')).reviewFileGroups;
  expect(reopened.grouping.classify('checkout.feature')).toBe('tests');

  reopened.resetPreset('tests');
  expect(reopened.grouping.classify('checkout.feature')).toBe('implementation');
  expect(reopened.grouping.classify('checkout.spec.ts')).toBe('tests');
});

it('persists preset pattern edits and restores the original without moving the group', async () => {
  const { reviewFileGroups } = await import('./preferences');
  reviewFileGroups.move('generated', -1);
  reviewFileGroups.savePreset('generated', ['^src/api/']);

  expect(reviewFileGroups.grouping.classify('SRC/API/client.ts')).toBe(
    'generated',
  );
  expect(reviewFileGroups.grouping.classify('dist/client.ts')).toBe(
    'implementation',
  );
  expect(reviewFileGroups.grouping.classify('client.ts', true)).toBe(
    'generated',
  );

  vi.resetModules();
  const reopened = (await import('./preferences')).reviewFileGroups;
  expect(reopened.grouping.classify('src/api/client.ts')).toBe('generated');
  expect(reopened.grouping.order.slice(-2)).toEqual(['generated', 'assets']);

  reopened.resetPreset('generated');
  expect(reopened.grouping.classify('src/api/client.ts')).toBe(
    'implementation',
  );
  expect(reopened.grouping.classify('dist/client.ts')).toBe('generated');
  expect(reopened.grouping.order.slice(-2)).toEqual(['generated', 'assets']);
});

it('allows clearing preset patterns and preserves priority for unchanged rules', async () => {
  const { getFileGroupPatterns, reviewFileGroups } = await import(
    './preferences'
  );
  reviewFileGroups.savePreset('docs', [
    ...getFileGroupPatterns('docs'),
    '\\.guide$',
  ]);
  expect(reviewFileGroups.grouping.classify('docs/example.test.ts')).toBe(
    'tests',
  );
  expect(reviewFileGroups.grouping.classify('example.guide')).toBe('docs');
  reviewFileGroups.savePreset('docs', ['[']);
  expect(reviewFileGroups.grouping.classify('example.guide')).toBe('docs');
  reviewFileGroups.savePreset('docs', []);
  expect(reviewFileGroups.grouping.classify('README.md')).toBe(
    'implementation',
  );
});

it('moves a group to a drop slot and preserves the order after reopening', async () => {
  const { reviewFileGroups } = await import('./preferences');
  reviewFileGroups.moveBefore('implementation', 'configuration');
  reviewFileGroups.moveBefore('configuration', 'tests');
  reviewFileGroups.moveBefore('tests', null);
  expect(reviewFileGroups.grouping.order.slice(0, 3)).toEqual([
    'configuration',
    'e2e',
    'implementation',
  ]);
  expect(reviewFileGroups.grouping.order.at(-1)).toBe('tests');

  vi.resetModules();
  const reopened = (await import('./preferences')).reviewFileGroups;
  expect(reopened.grouping.order).toEqual(reviewFileGroups.grouping.order);
});

it('restores the original groups, order and patterns together', async () => {
  const { reviewFileGroups } = await import('./preferences');
  const original = [...reviewFileGroups.grouping.order];
  expect(reviewFileGroups.isDefault).toBe(true);

  reviewFileGroups.move('tests', -1);
  reviewFileGroups.savePreset('docs', ['^manuals/']);
  reviewFileGroups.save('API', ['^src/api/']);
  expect(reviewFileGroups.isDefault).toBe(false);

  reviewFileGroups.restoreDefaults();
  expect(reviewFileGroups.isDefault).toBe(true);
  expect(reviewFileGroups.grouping.order).toEqual(original);
  expect(reviewFileGroups.grouping.classify('README.md')).toBe('docs');
  expect(reviewFileGroups.grouping.classify('src/api/client.ts')).toBe(
    'implementation',
  );

  vi.resetModules();
  expect((await import('./preferences')).reviewFileGroups.isDefault).toBe(true);
});
