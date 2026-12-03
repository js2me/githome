import { describe, expect, it } from 'vitest';
import { mergeReadinessOf, summarizeMergeReadiness } from './merge-readiness';

describe('merge readiness', () => {
  it.each([
    ['ci_must_pass', 'ci'],
    ['ci_still_running', 'ci'],
    ['security_policy_pipeline_check', 'ci'],
    ['not_approved', 'approval'],
    ['mergeable', 'ready'],
    ['requested_changes', 'other'],
    ['discussions_not_resolved', 'other'],
    ['checking', 'other'],
    ['unchecked', 'other'],
    ['can_be_merged', 'other'],
    [undefined, 'other'],
  ])(
    'uses the reported detailed status %s',
    (detailed_merge_status, expected) => {
      expect(mergeReadinessOf({ state: 'opened', detailed_merge_status })).toBe(
        expected,
      );
    },
  );

  it('does not consider drafts, closed requests or conflicts ready', () => {
    const ready = { state: 'opened', detailed_merge_status: 'mergeable' };
    expect(mergeReadinessOf({ ...ready, draft: true })).toBe('other');
    expect(mergeReadinessOf({ ...ready, work_in_progress: true })).toBe(
      'other',
    );
    expect(mergeReadinessOf({ ...ready, has_conflicts: true })).toBe('other');
    expect(mergeReadinessOf({ ...ready, state: 'closed' })).toBe('other');
  });

  it('counts each loaded request once in its primary bucket', () => {
    const requests = [
      'ci_must_pass',
      'ci_still_running',
      'not_approved',
      'mergeable',
      'checking',
    ].map((detailed_merge_status) => ({
      state: 'opened',
      detailed_merge_status,
    }));
    expect(summarizeMergeReadiness(requests)).toEqual({
      total: 5,
      counts: { ci: 2, approval: 1, ready: 1, other: 1 },
    });
  });
});
