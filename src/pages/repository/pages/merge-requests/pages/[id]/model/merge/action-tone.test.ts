import { describe, expect, it } from 'vitest';
import { mergeActionTone } from './action-tone';

const available = {
  canOpen: true,
  failedChecks: false,
  isMerging: false,
  scheduled: false,
};

describe('merge action tone', () => {
  it.each([
    ['mergeable', 'ready'],
    ['checking', 'waiting'],
    ['ci_still_running', 'waiting'],
    ['not_approved', 'warning'],
    ['ci_must_pass', 'warning'],
    ['discussions_not_resolved', 'warning'],
    ['conflict', 'blocked'],
    ['need_rebase', 'blocked'],
    ['unknown', 'neutral'],
  ])('uses %s from GitLab to select %s', (detailedStatus, tone) => {
    expect(
      mergeActionTone({ detailed_merge_status: detailedStatus }, available),
    ).toBe(tone);
  });

  it('does not show ready for a draft, failed check, or an unavailable action', () => {
    const ready = { detailed_merge_status: 'mergeable' };
    expect(mergeActionTone({ ...ready, draft: true }, available)).toBe(
      'warning',
    );
    expect(mergeActionTone(ready, { ...available, failedChecks: true })).toBe(
      'warning',
    );
    expect(mergeActionTone(ready, { ...available, canOpen: false })).toBe(
      'neutral',
    );
  });

  it('prefers known blockers and respects older GitLab responses', () => {
    expect(
      mergeActionTone(
        { has_conflicts: true },
        { ...available, canOpen: false },
      ),
    ).toBe('blocked');
    expect(
      mergeActionTone({ merge_status: 'cannot_be_merged' }, available),
    ).toBe('blocked');
    expect(mergeActionTone({ merge_status: 'can_be_merged' }, available)).toBe(
      'neutral',
    );
  });

  it('keeps scheduled and ongoing merges distinct', () => {
    expect(mergeActionTone({}, { ...available, scheduled: true })).toBe(
      'scheduled',
    );
    expect(mergeActionTone({}, { ...available, isMerging: true })).toBe(
      'merging',
    );
  });
});
