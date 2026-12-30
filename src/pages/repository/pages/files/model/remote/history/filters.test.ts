import { createMemoryHistory } from 'mobx-location-history';
import { expect, it } from 'vitest';
import { historyQuery, previousFilters, rememberFilters } from './filters';

it('preserves Git path whitespace and maps inclusive dates to local day boundaries', () => {
  const query = historyQuery({
    ref: 'release/12',
    path: 'before / file #1.ts ',
    author: ' author@example.test ',
    follow: false,
    firstParent: true,
    since: '2026-03-29',
    until: '2026-03-29',
  });
  expect(query).toEqual({
    ref_name: 'release/12',
    path: 'before / file #1.ts ',
    author: 'author@example.test',
    follow: false,
    first_parent: true,
    since: new Date(2026, 2, 29, 0, 0, 0, 0).toISOString(),
    until: new Date(2026, 2, 29, 23, 59, 59, 999).toISOString(),
  });
});
it('only includes follow when a path is selected', () => {
  expect(historyQuery({ ref: 'main', path: 'a' }).follow).toBe(true);
  const query = historyQuery({ ref: 'main', path: '', follow: true });
  expect(query.follow).toBeUndefined();
  expect(query.path).toBeUndefined();
});
it.each(['', '..', '.', '-invalid'])('rejects invalid refs %s', (ref) => {
  expect(() => historyQuery({ ref, path: '' })).toThrow();
});
it.each([
  ['2025-02-29', '2026-03-29'],
  ['2026-03-29', '2026-03-28'],
  ['2026-02-29', '2026-13-05'],
  ['2026-01-32', '2026-12-31'],
])('rejects invalid and reversed date ranges %s … %s', (since, until) => {
  expect(() => historyQuery({ ref: 'main', path: '', since, until })).toThrow();
});
it('restores history once and only on the original Back entry', () => {
  const history = createMemoryHistory({ initialEntries: ['/files'] });
  const workspace = { history };
  const filters = { ref: 'main', path: 'foo', author: 'example' };
  rememberFilters(workspace, filters);
  history.push('/commit/1');
  expect(previousFilters(workspace)).toBeUndefined();
  history.back();
  expect(previousFilters(workspace)).toEqual(filters);
  expect(previousFilters(workspace)).toBeUndefined();
});
