import { expect, it } from 'vitest';
import { matchesRefPattern } from './ref-pattern';

it.each([
  ['*', 'release/1.0', true],
  ['release-*', 'release-', true],
  ['release-*', 'Release-1', false],
  ['release-*', 'pre-release-1', false],
  ['*-prod', 'v1-prod-rc', false],
  ['v*-prod', 'v1.0-prod', true],
  ['v*-*-prod', 'v1.0-eu-prod', true],
  ['v*-*-prod', 'v1.0-prod', false],
  ['*a**b*', 'abc', true],
  ['*a*b*', 'ba', false],
  ['v1.*+*', 'v1.0+10', true],
  ['v1.*+*', 'v1x0+10', false],
  ['v1', 'v1', true],
  ['v1', 'v10', false],
] as const)(
  'matches pattern %s against the entire ref %s',
  (pattern, ref, result) => {
    expect(matchesRefPattern(ref, pattern)).toBe(result);
  },
);
