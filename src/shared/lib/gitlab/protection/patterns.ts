import type { Rule } from '@/shared/api/gitlab/endpoints/protection/rules';
import { matchesRefPattern } from '@/shared/lib/gitlab/ref-pattern';
import { samePermissions } from './rules';

export function validPattern(pattern: string) {
  return pattern.includes('*') && validBranchRuleName(pattern);
}

export function validBranchRuleName(pattern: string) {
  return (
    pattern.length > 0 &&
    pattern !== 'HEAD' &&
    pattern !== '@' &&
    !pattern.startsWith('-') &&
    !pattern.endsWith('.') &&
    !pattern.includes('..') &&
    !pattern.includes('@{') &&
    !/[\s~^:?[\]\\]/.test(pattern) &&
    !Array.from(pattern).some(
      (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
    ) &&
    pattern
      .split('/')
      .every((part) => part && !part.startsWith('.') && !part.endsWith('.lock'))
  );
}

export function intersects(a: string, b: string) {
  if (!a.includes('*')) return matchesRefPattern(a, b);
  if (!b.includes('*')) return matchesRefPattern(b, a);
  // Each '*' can match a slash and an arbitrary sequence. Interior literal
  // parts can be concatenated, so only incompatible anchors prevent a match.
  const start = a.slice(0, a.indexOf('*'));
  const otherStart = b.slice(0, b.indexOf('*'));
  const end = a.slice(a.lastIndexOf('*') + 1);
  const otherEnd = b.slice(b.lastIndexOf('*') + 1);
  return (
    (start.startsWith(otherStart) || otherStart.startsWith(start)) &&
    (end.endsWith(otherEnd) || otherEnd.endsWith(end))
  );
}

export function reviewPattern(
  name: string,
  rules: Rule[],
  branches: { name: string }[],
) {
  const related = rules.filter(
    (rule) =>
      (rule.inherited || rule.name !== name) && intersects(name, rule.name),
  );
  return {
    name,
    all: /^\*+$/.test(name),
    matches: name.includes('*')
      ? branches
          .map((b) => b.name)
          .filter((branch) => matchesRefPattern(branch, name))
          .sort()
      : [],
    related,
  };
}

export type PatternReview = ReturnType<typeof reviewPattern>;

export function sameReview(a: PatternReview, b: PatternReview) {
  const key = (rule: Rule) =>
    JSON.stringify([rule.name, !!rule.inherited, rule.id]);
  const related = new Map(b.related.map((rule) => [key(rule), rule]));
  return (
    a.name === b.name &&
    a.matches.length === b.matches.length &&
    a.matches.every((name, index) => b.matches[index] === name) &&
    a.related.length === b.related.length &&
    a.related.every((item) => {
      const other = related.get(key(item));
      return !!other && samePermissions(item, other, true);
    })
  );
}
