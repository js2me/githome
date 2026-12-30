import { expect, it } from 'vitest';
import { memberChoices, toggleChoice } from './picker';

it('keeps assigned users missing from the project and prefers loaded names over stale ones', () => {
  const items = memberChoices([
    { id: 1, name: 'Former member' },
    { id: 2, name: 'Old' },
    { id: 2, username: 'dev', name: 'Developer' },
    { name: 'No ID' },
  ]);
  expect(items.map((item) => item.name)).toEqual([
    'Former member',
    'Developer',
  ]);
});

it('toggles independent reviewers and replaces or clears a single milestone', () => {
  expect(toggleChoice(['1'], '2', true)).toEqual(['1', '2']);
  expect(toggleChoice(['1', '2'], '1', true)).toEqual(['2']);
  expect(toggleChoice(['1'], '2', false)).toEqual(['2']);
  expect(toggleChoice(['2'], '2', false)).toEqual([]);
});
