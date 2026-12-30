import { expect, it } from 'vitest';
import type { Rule } from '@/shared/api/gitlab/endpoints/protection/rules';
import {
  intersects,
  reviewPattern,
  sameReview,
  validBranchRuleName,
  validPattern,
} from './patterns';

const rule = (name: string, inherited = false): Rule => ({
  name,
  inherited,
  allow_force_push: false,
  merge_access_levels: [{ access_level: 40 }],
  push_access_levels: [{ access_level: 0 }],
});
const refs = ['dev', 'Release/1', 'release/1', 'release/mobile/v1', 'main'].map(
  (name) => ({ name }),
);

it('accepts case-sensitive GitLab wildcards and rejects malformed or literal refs', () => {
  for (const name of [
    '*',
    '**',
    'release/*',
    '*-stable',
    '*qa*',
    'docs/*/README*',
    'тест/*',
  ])
    expect(validPattern(name), name).toBe(true);
  for (const name of [
    '',
    'main',
    '.*',
    '*/.dot',
    'a//*',
    '*/',
    'a *',
    'dev-*/a.lock',
    'x.*..',
    '-refs*',
    '*?.x',
    'bad[abc]*',
    'a:*',
    '*\u0000',
    '*\n',
    'x*\\z',
  ])
    expect(validPattern(name), name).toBe(false);
});
it('allows literal branch rules and rejects unsafe Git names', () => {
  for (const name of ['main', 'test/42', 'release/*', 'ветка/обновление'])
    expect(validBranchRuleName(name)).toBe(true);
  for (const name of [
    'HEAD',
    '@',
    'test@{2}',
    'a..b',
    '../a',
    '..',
    '-delete',
    'prod.',
    'x.lock',
    'x//y',
    'feature/',
  ])
    expect(validBranchRuleName(name)).toBe(false);
});
it('includes future intersections even when the current repository is empty', () => {
  for (const pair of [
    ['*', 'other'],
    ['release/*', '*-stable'],
    ['release/*', 'release/old*'],
    ['*x*y*', '*y*x*'],
    ['release/*', 'release/sub/1'],
    ['release/1', 'release/*'],
  ])
    expect(intersects(pair[0], pair[1])).toBe(true);
  for (const pair of [
    ['release/*', 'Release/*'],
    ['*ab', '*ac'],
    ['x*y', 'a*y'],
    ['*test*', 'review'],
  ])
    expect(intersects(pair[0], pair[1])).toBe(false);
});
it('previews all current matches, other rules and duplicate inherited names independently', () => {
  const rules = [
    rule('release/*'),
    rule('release/*', true),
    rule('*-stable'),
    rule('docs/*'),
    rule('main'),
  ];
  const preview = reviewPattern('release/*', rules, refs);
  expect(preview.all).toBe(false);
  expect(preview.matches).toEqual(['release/1', 'release/mobile/v1']);
  expect(preview.related).toEqual([rules[1], rules[2]]);
  const all = reviewPattern('*', rules, refs);
  expect(all.all).toBe(true);
  expect(all.matches).toHaveLength(refs.length);
  expect(all.related).toEqual(rules);
  expect(reviewPattern('future/*', rules, refs).matches).toEqual([]);
});
it('ignores ordering and unrelated branches but catches new matches and changed inherited rules', () => {
  const rules = [rule('release/1', true), rule('*-stable')];
  const preview = reviewPattern('release/*', rules, refs);
  expect(
    sameReview(
      preview,
      reviewPattern('release/*', [...rules].reverse(), [...refs].reverse()),
    ),
  ).toBe(true);
  expect(
    sameReview(
      preview,
      reviewPattern('release/*', rules, [...refs, { name: 'extra' }]),
    ),
  ).toBe(true);
  expect(
    sameReview(
      preview,
      reviewPattern('release/*', rules, [...refs, { name: 'release/two' }]),
    ),
  ).toBe(false);
  expect(
    sameReview(
      preview,
      reviewPattern(
        'release/*',
        [{ ...rules[0], code_owner_approval_required: true }, rules[1]],
        refs,
      ),
    ),
  ).toBe(false);
});
