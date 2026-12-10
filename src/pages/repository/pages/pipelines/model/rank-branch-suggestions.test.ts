import { describe, expect, it } from 'vitest';
import { rankBranchSuggestions } from './rank-branch-suggestions';

const branch = (name: string, flags = {}) => ({
  name,
  default: false,
  protected: false,
  ...flags,
});

describe('rankBranchSuggestions', () => {
  it('prioritizes protected and default branches, then sorts each group by length', () => {
    const branches = [
      branch('feature/long'),
      branch('release/stable', { protected: true }),
      branch('ci'),
      branch('main', { default: true }),
      branch('dev', { protected: true }),
      branch('ab'),
    ];

    expect(rankBranchSuggestions(branches).map(({ name }) => name)).toEqual([
      'dev',
      'main',
      'release/stable',
      'ab',
      'ci',
      'feature/long',
    ]);
    expect(branches[0].name).toBe('feature/long');
  });

  it('limits suggestions only after ranking branches from later pages', () => {
    const branches = Array.from({ length: 100 }, (_, index) =>
      branch(`feature/${index}`),
    );
    branches.push(branch('main', { default: true }), branch('fix'));

    const suggestions = rankBranchSuggestions(branches);

    expect(suggestions).toHaveLength(10);
    expect(suggestions.slice(0, 2).map(({ name }) => name)).toEqual([
      'main',
      'fix',
    ]);
  });
});
